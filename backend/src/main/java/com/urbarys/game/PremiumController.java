package com.urbarys.game;

import com.fasterxml.jackson.databind.JsonNode;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Server-authoritative wallet. Never accepts an amount or balance from the browser.
 * Billing webhook integration must be a separate verified, idempotent implementation.
 */
@RestController
@RequestMapping("/api/v1/premium")
class PremiumController {
    record Wallet(long gems,long dollars) {}
    record Mission(String id,int required,long gems,long dollars) {}
    private static final Map<String,Mission> MISSIONS=Map.of(
        "first_roads",new Mission("first_roads",12,2,80),
        "first_homes",new Mission("first_homes",5,3,120)
    );
    private final JdbcTemplate jdbc;
    private final CityRepository cities;

    PremiumController(JdbcTemplate jdbc,CityRepository cities) {
        this.jdbc=jdbc;
        this.cities=cities;
    }

    @GetMapping("/wallet")
    @Transactional(readOnly=true)
    Wallet wallet(Principal principal) {
        return jdbc.query(
            "SELECT gems,dollars FROM premium_wallets WHERE owner_name=?",
            (rs,i)->new Wallet(rs.getLong("gems"),rs.getLong("dollars")),
            principal.getName()
        ).stream().findFirst().orElse(new Wallet(0,0));
    }

    @GetMapping("/ledger")
    @Transactional(readOnly=true)
    List<Map<String,Object>> ledger(Principal principal) {
        return jdbc.queryForList(
            "SELECT id,event_key,kind,gems_delta,dollars_delta,created_at "+
            "FROM premium_ledger WHERE owner_name=? ORDER BY created_at DESC,id DESC LIMIT 50",
            principal.getName()
        );
    }

    @PostMapping("/cities/{cityId}/missions/{missionId}/claim")
    @Transactional
    Wallet claim(@PathVariable UUID cityId,@PathVariable String missionId,Principal principal) {
        String owner=principal.getName();
        Mission mission=MISSIONS.get(missionId);
        if(mission==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Mission unavailable");

        // Serialize claims for this player, including requests against different cities.
        jdbc.update("INSERT INTO premium_wallets(owner_name) VALUES (?) ON CONFLICT DO NOTHING",owner);
        jdbc.queryForObject("SELECT owner_name FROM premium_wallets WHERE owner_name=? FOR UPDATE",String.class,owner);

        var city=cities.get(cityId,owner,true)
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"City unavailable"));

        if(!eligible(city.state(),mission))
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,"Mission not complete");

        // Reward once per player and mission, not once per city: creating cities cannot farm gems.
        String eventKey="mission:"+missionId;
        Integer awarded=jdbc.queryForObject(
            "SELECT count(*) FROM premium_ledger WHERE owner_name=? AND event_key=?",
            Integer.class,owner,eventKey);
        if(awarded!=null&&awarded>0)return wallet(owner);

        int inserted=jdbc.update(
            "INSERT INTO premium_mission_claims(owner_name,city_id,mission_id) VALUES (?,?,?) ON CONFLICT DO NOTHING",
            owner,cityId,missionId);
        if(inserted==0)return wallet(owner);
        jdbc.update(
            "INSERT INTO premium_ledger(id,owner_name,event_key,kind,gems_delta,dollars_delta) "+
            "VALUES (?,?,?,?,?,?)",
            UUID.randomUUID(),owner,eventKey,"MISSION_REWARD",mission.gems(),mission.dollars()
        );
        jdbc.update(
            "UPDATE premium_wallets SET gems=gems+?,dollars=dollars+?,updated_at=now() WHERE owner_name=?",
            mission.gems(),mission.dollars(),owner
        );
        return wallet(owner);
    }

    private Wallet wallet(String owner) {
        return jdbc.queryForObject(
            "SELECT gems,dollars FROM premium_wallets WHERE owner_name=?",
            (rs,i)->new Wallet(rs.getLong("gems"),rs.getLong("dollars")),owner
        );
    }

    static boolean eligible(JsonNode state,Mission mission) {
        if(state==null||!state.path("grid").isArray())return false;
        int count=0;
        String tile=mission.id().equals("first_roads")?"road":"house";
        for(JsonNode row:state.path("grid"))
            if(row.isArray())for(JsonNode cell:row)if(tile.equals(cell.asText()))count++;
        return count>=mission.required();
    }
}
