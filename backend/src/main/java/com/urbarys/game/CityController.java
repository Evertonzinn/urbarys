package com.urbarys.game;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.security.Principal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Validated
@RequestMapping("/api/v1/cities")
class CityController {
    private static final int SIZE=32, ORIGINAL=22, MAX_STORAGE=100, MAX_QUEUE=3;
    private static final Map<String,Integer> COST=Map.ofEntries(
        Map.entry("road",80),Map.entry("house",350),Map.entry("tower",1200),
        Map.entry("shop",650),Map.entry("park",250),Map.entry("power",1500),
        Map.entry("water",1200),Map.entry("sewage",1400),Map.entry("factory",900),
        Map.entry("workshop",750));
    private static final Map<String,Integer> REGION_COST=Map.of("north",3500,"east",5500,"southeast",8500);
    private static final Set<String> NEEDS_ROAD=Set.of("house","tower","shop","power","water","sewage","factory","workshop");
    private static final Map<String,Good> GOODS=Map.of(
        "wood",new Good("factory",20,48,22,Map.of()),
        "metal",new Good("factory",30,58,26,Map.of()),
        "bricks",new Good("factory",45,70,32,Map.of()),
        "plastic",new Good("factory",60,84,38,Map.of()),
        "planks",new Good("workshop",40,145,68,Map.of("wood",2)),
        "tools",new Good("workshop",70,225,102,Map.of("metal",2,"plastic",1)),
        "concrete",new Good("workshop",90,240,112,Map.of("bricks",2,"metal",1)),
        "furniture",new Good("workshop",120,330,155,Map.of("planks",2,"plastic",1)));
    private record Good(String kind,int seconds,int buy,int sell,Map<String,Integer> inputs) {}
    record Command(@NotNull UUID requestId,@NotNull Long expectedRevision,@NotBlank String type,
                   Integer x,Integer y,String item) {}
    record City(UUID id,long revision,JsonNode state) {}
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    CityController(JdbcTemplate jdbc,ObjectMapper json){this.jdbc=jdbc;this.json=json;}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public City create(Principal principal) {
        UUID id=UUID.randomUUID();
        ObjectNode state=newCity();
        jdbc.update("INSERT INTO game_cities (id,owner_name,state) VALUES (?,?,?::jsonb)",
            id,principal.getName(),state.toString());
        return new City(id,0,state);
    }

    @GetMapping
    public List<City> list(Principal principal){
        return jdbc.query("SELECT id,revision,state FROM game_cities WHERE owner_name=? ORDER BY updated_at DESC LIMIT 30",
            (rs,row)->city(rs),principal.getName());
    }

    @GetMapping("/{id}")
    public City get(@PathVariable UUID id,Principal principal){
        return jdbc.query("SELECT id,revision,state FROM game_cities WHERE id=? AND owner_name=?",
            (rs,row)->city(rs),id,principal.getName()).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping("/{id}/commands")
    @Transactional
    public City command(@PathVariable UUID id,@Valid @RequestBody Command action,Principal principal){
        var locked=jdbc.query("SELECT id,revision,state FROM game_cities WHERE id=? AND owner_name=? FOR UPDATE",
            (rs,row)->city(rs),id,principal.getName()).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
        var duplicate=jdbc.query("SELECT response::text FROM game_commands WHERE city_id=? AND request_id=?",
            (rs,row)->rs.getString(1),id,action.requestId());
        if(!duplicate.isEmpty()){
            try{return json.readValue(duplicate.getFirst(),City.class);}
            catch(Exception ex){throw new IllegalStateException("Stored response is invalid",ex);}
        }
        if(locked.revision()!=action.expectedRevision())
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Revision conflict");
        ObjectNode state=(ObjectNode)locked.state().deepCopy();
        apply(state,action);
        City result=new City(id,locked.revision()+1,state);
        jdbc.update("UPDATE game_cities SET revision=?,state=?::jsonb,updated_at=now() WHERE id=?",
            result.revision(),state.toString(),id);
        try{
            jdbc.update("INSERT INTO game_commands(city_id,request_id,response) VALUES (?,?,?::jsonb)",
                id,action.requestId(),json.writeValueAsString(result));
        }catch(com.fasterxml.jackson.core.JsonProcessingException ex){
            throw new IllegalStateException("Response serialization failed",ex);
        }
        return result;
    }

    private City city(ResultSet rs) throws SQLException{
        try{return new City((UUID)rs.getObject("id"),rs.getLong("revision"),
            json.readTree(rs.getString("state")));}
        catch(com.fasterxml.jackson.core.JsonProcessingException ex){
            throw new SQLException("Invalid persisted city",ex);
        }
    }
    private ObjectNode newCity(){
        ObjectNode state=json.createObjectNode();
        ArrayNode grid=state.putArray("grid");
        for(int y=0;y<SIZE;y++){
            ArrayNode row=grid.addArray();
            for(int x=0;x<SIZE;x++){
                if(y==11&&x>=8&&x<=13)row.add("road");
                else if(y==10&&(x==10||x==12))row.add("house");
                else if(y==12&&x==11)row.add("park");
                else row.addNull();
            }
        }
        state.put("money",11000);state.put("day",1);
        state.putArray("unlockedRegions");
        ObjectNode stock=state.putObject("inventory");
        GOODS.keySet().forEach(k->stock.put(k,0));
        stock.put("wood",4);stock.put("metal",3);stock.put("bricks",3);
        state.putObject("production");
        state.put("lastTick",System.currentTimeMillis());
        return state;
    }
    private void apply(ObjectNode state,Command action){
        String type=action.type().toUpperCase(java.util.Locale.ROOT);
        switch(type){
            case "BUILD" -> build(state,action);
            case "DEMOLISH" -> demolish(state,action);
            case "UNLOCK" -> unlock(state,action.item());
            case "PRODUCE" -> produce(state,action);
            case "COLLECT" -> collect(state,action);
            case "BUY","SELL" -> trade(state,action.item(),type.equals("BUY"));
            case "TICK" -> tick(state);
            default -> throw invalid("Unknown command");
        }
    }
    private ResponseStatusException invalid(String message){
        return new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,message);
    }
    private int coordinate(Integer value){
        if(value==null||value<0||value>=SIZE)throw invalid("Invalid position");
        return value;
    }
    private ArrayNode row(ObjectNode state,int y){return (ArrayNode)state.withArray("grid").get(y);}
    private String tile(ObjectNode state,int x,int y){
        if(x<0||x>=SIZE||y<0||y>=SIZE)return "";
        JsonNode node=row(state,y).get(x);
        return node.isNull()?"":node.asText();
    }
    private boolean road(ObjectNode state,int x,int y){
        return tile(state,x+1,y).equals("road")||tile(state,x-1,y).equals("road")
            ||tile(state,x,y+1).equals("road")||tile(state,x,y-1).equals("road");
    }
    private String region(int x,int y){
        if(x<ORIGINAL&&y<ORIGINAL)return "";
        if(x>=ORIGINAL&&y>=ORIGINAL)return "southeast";
        return x>=ORIGINAL?"east":"north";
    }
    private void requireLand(ObjectNode state,int x,int y){
        String region=region(x,y);
        if(!region.isEmpty()&&!contains(state.withArray("unlockedRegions"),region))throw invalid("Land locked");
    }
    private boolean contains(ArrayNode array,String value){
        for(JsonNode node:array)if(node.asText().equals(value))return true;
        return false;
    }
    private void charge(ObjectNode state,int cost){
        if(state.path("money").asLong()<cost)throw invalid("Insufficient coins");
        state.put("money",state.path("money").asLong()-cost);
    }
    private void build(ObjectNode state,Command action){
        int x=coordinate(action.x()),y=coordinate(action.y());
        String item=action.item();
        if(!COST.containsKey(item))throw invalid("Invalid building");
        requireLand(state,x,y);
        if(!tile(state,x,y).isEmpty())throw invalid("Occupied land");
        if(NEEDS_ROAD.contains(item)&&!road(state,x,y))throw invalid("Road required");
        charge(state,COST.get(item));
        row(state,y).set(x,json.getNodeFactory().textNode(item));
    }
    private void demolish(ObjectNode state,Command action){
        int x=coordinate(action.x()),y=coordinate(action.y());
        requireLand(state,x,y);
        if(tile(state,x,y).isEmpty())throw invalid("Empty land");
        charge(state,50);
        row(state,y).set(x,json.getNodeFactory().nullNode());
        ((ObjectNode)state.path("production")).remove(x+","+y);
    }
    private void unlock(ObjectNode state,String region){
        Integer cost=REGION_COST.get(region);
        if(cost==null)throw invalid("Unknown region");
        if(contains(state.withArray("unlockedRegions"),region))throw invalid("Already unlocked");
        charge(state,cost);
        state.withArray("unlockedRegions").add(region);
    }
    private int stored(ObjectNode state,String item){return state.path("inventory").path(item).asInt();}
    private int occupied(ObjectNode state){
        return GOODS.keySet().stream().mapToInt(k->stored(state,k)).sum();
    }
    private void produce(ObjectNode state,Command action){
        int x=coordinate(action.x()),y=coordinate(action.y());
        Good good=GOODS.get(action.item());
        if(good==null||!tile(state,x,y).equals(good.kind()))throw invalid("Incompatible facility");
        if(!road(state,x,y))throw invalid("Road required");
        ObjectNode production=(ObjectNode)state.path("production");
        String site=x+","+y;
        if(!production.has(site))production.set(site,json.createArrayNode());
        ArrayNode queue=(ArrayNode)production.get(site);
        if(queue.size()>=MAX_QUEUE)throw invalid("Production queue full");
        for(var input:good.inputs().entrySet())
            if(stored(state,input.getKey())<input.getValue())throw invalid("Missing resources");
        ObjectNode inventory=(ObjectNode)state.path("inventory");
        good.inputs().forEach((key,qty)->inventory.put(key,stored(state,key)-qty));
        long now=System.currentTimeMillis(),start=now;
        if(!queue.isEmpty())start=Math.max(now,queue.get(queue.size()-1).path("readyAt").asLong());
        ObjectNode job=json.createObjectNode();
        job.put("good",action.item());job.put("startedAt",start);
        job.put("readyAt",start+good.seconds()*1000L);
        queue.add(job);
    }
    private void collect(ObjectNode state,Command action){
        int x=coordinate(action.x()),y=coordinate(action.y());
        JsonNode tasks=state.path("production").path(x+","+y);
        if(!(tasks instanceof ArrayNode queue)||queue.isEmpty())throw invalid("Empty queue");
        JsonNode first=queue.get(0);
        if(first.path("readyAt").asLong()>System.currentTimeMillis())throw invalid("Not ready");
        if(occupied(state)>=MAX_STORAGE)throw invalid("Warehouse full");
        String good=first.path("good").asText();
        if(!GOODS.containsKey(good))throw invalid("Unknown item");
        ((ObjectNode)state.path("inventory")).put(good,stored(state,good)+1);
        queue.remove(0);
    }
    private void trade(ObjectNode state,String item,boolean buy){
        Good good=GOODS.get(item);
        if(good==null)throw invalid("Unknown item");
        ObjectNode inventory=(ObjectNode)state.path("inventory");
        if(buy){
            if(occupied(state)>=MAX_STORAGE)throw invalid("Warehouse full");
            charge(state,good.buy());
            inventory.put(item,stored(state,item)+1);
        }else{
            if(stored(state,item)<1)throw invalid("Insufficient stock");
            inventory.put(item,stored(state,item)-1);
            state.put("money",state.path("money").asLong()+good.sell());
        }
    }
    private void tick(ObjectNode state){
        long now=System.currentTimeMillis(),previous=state.path("lastTick").asLong(now);
        long days=Math.max(0,Math.min(300,(now-previous)/8000));
        if(days==0)return;
        int roads=0,houses=0,towers=0,shops=0,parks=0,plants=0,factories=0,workshops=0;
        for(int y=0;y<SIZE;y++)for(int x=0;x<SIZE;x++){
            switch(tile(state,x,y)){
                case "road"->roads++;
                case "house"->houses++;
                case "tower"->towers++;
                case "shop"->shops++;
                case "park"->parks++;
                case "power","water","sewage"->plants++;
                case "factory"->factories++;
                case "workshop"->workshops++;
                default->{}
            }
        }
        long balance=(long)(houses*8+towers*30)*5+shops*70
            -(roads*4L+houses*6L+towers*19L+shops*11L+parks*12L+plants*50L+factories*16L+workshops*12L);
        state.put("money",state.path("money").asLong()+days*balance);
        state.put("day",state.path("day").asLong()+days);
        state.put("lastTick",previous+days*8000);
    }
}
