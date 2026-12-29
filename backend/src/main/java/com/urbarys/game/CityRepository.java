package com.urbarys.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class CityRepository {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    CityRepository(JdbcTemplate jdbc,ObjectMapper json){this.jdbc=jdbc;this.json=json;}

    CityController.City create(String owner,com.fasterxml.jackson.databind.node.ObjectNode state){
        UUID id=UUID.randomUUID();
        jdbc.update("INSERT INTO game_cities (id,owner_name,state) VALUES (?,?,?::jsonb)",
            id,owner,state.toString());
        return new CityController.City(id,0,state);
    }
    List<CityController.City> list(String owner){
        return jdbc.query("SELECT id,revision,state FROM game_cities WHERE owner_name=? ORDER BY updated_at DESC LIMIT 30",
            (rs,index)->map(rs),owner);
    }
    Optional<CityController.City> get(UUID id,String owner,boolean lock){
        String sql="SELECT id,revision,state FROM game_cities WHERE id=? AND owner_name=?"+(lock?" FOR UPDATE":"");
        return jdbc.query(sql,(rs,index)->map(rs),id,owner).stream().findFirst();
    }
    Optional<String> recorded(UUID cityId,UUID requestId){
        return jdbc.query("SELECT response::text FROM game_commands WHERE city_id=? AND request_id=?",
            (rs,index)->rs.getString(1),cityId,requestId).stream().findFirst();
    }
    void update(CityController.City city){
        jdbc.update("UPDATE game_cities SET revision=?,state=?::jsonb,updated_at=now() WHERE id=?",
            city.revision(),city.state().toString(),city.id());
    }
    void record(UUID cityId,UUID requestId,CityController.City result){
        try{
            jdbc.update("INSERT INTO game_commands(city_id,request_id,response) VALUES (?,?,?::jsonb)",
                cityId,requestId,json.writeValueAsString(result));
        }catch(JsonProcessingException exception){
            throw new IllegalStateException("Unable to serialize command response",exception);
        }
    }
    private CityController.City map(ResultSet rs) throws SQLException{
        try{
            return new CityController.City((UUID)rs.getObject("id"),
                rs.getLong("revision"),json.readTree(rs.getString("state")));
        }catch(JsonProcessingException exception){
            throw new SQLException("Invalid city state",exception);
        }
    }
}
