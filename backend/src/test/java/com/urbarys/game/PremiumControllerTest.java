package com.urbarys.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PremiumControllerTest {
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final CityRepository cities=mock(CityRepository.class);
    private final PremiumController controller=new PremiumController(jdbc,cities);
    private final Principal player=()->"player";
    private final ObjectMapper json=new ObjectMapper();

    @Test void rejectsUnfinishedMissionWithoutCrediting() throws Exception {
        var city=new CityController.City(UUID.randomUUID(),0,
            json.readTree("{\"grid\":[[\"road\",\"house\"]]}"));
        when(jdbc.queryForObject(anyString(),eq(String.class),eq("player"))).thenReturn("player");
        when(cities.get(eq(city.id()),eq("player"),eq(true))).thenReturn(java.util.Optional.of(city));
        assertThrows(ResponseStatusException.class,
            ()->controller.claim(city.id(),"first_roads",player));
        verify(jdbc,never()).update(contains("INSERT INTO premium_ledger"),any(Object[].class));
    }

    @Test void rejectsUnsupportedMission() {
        assertThrows(ResponseStatusException.class,
            ()->controller.claim(UUID.randomUUID(),"unknown",player));
        verifyNoInteractions(jdbc,cities);
    }

    @Test void retriesReturnExistingBalanceWithoutDoubleReward() throws Exception {
        var city=new CityController.City(UUID.randomUUID(),0,
            json.readTree("{\"grid\":[[\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\",\"road\"]]}"));
        when(jdbc.queryForObject(anyString(),eq(String.class),eq("player"))).thenReturn("player");
        when(cities.get(eq(city.id()),eq("player"),eq(true))).thenReturn(java.util.Optional.of(city));
        when(jdbc.queryForObject(contains("SELECT count(*) FROM premium_ledger"),eq(Integer.class),eq("player"),eq("mission:first_roads"))).thenReturn(1);
        when(jdbc.queryForObject(contains("SELECT gems,dollars FROM premium_wallets"),any(org.springframework.jdbc.core.RowMapper.class),eq("player")))
            .thenReturn(new PremiumController.Wallet(2,80));
        PremiumController.Wallet wallet=controller.claim(city.id(),"first_roads",player);
        assertEquals(2,wallet.gems());
        assertEquals(80,wallet.dollars());
        verify(jdbc,never()).update(startsWith("UPDATE premium_wallets"),any(Object[].class));
    }

    @Test void walletReturnsZeroWithoutRow() {
        when(jdbc.query(anyString(),any(org.springframework.jdbc.core.RowMapper.class),eq("player"))).thenReturn(List.of());
        assertEquals(new PremiumController.Wallet(0,0),controller.wallet(player));
    }
}
