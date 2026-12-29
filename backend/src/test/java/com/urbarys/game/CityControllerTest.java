package com.urbarys.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class CityControllerTest {
    private final CityController controller=new CityController(mock(JdbcTemplate.class),new ObjectMapper());
    private CityController.Command cmd(String type,Integer x,Integer y,String item){
        return new CityController.Command(UUID.randomUUID(),0L,type,x,y,item);
    }
    @Test void startsWithFullMapAndOriginalCity(){
        ObjectNode city=controller.newCity();
        assertEquals(32,city.path("grid").size());
        assertEquals(32,city.path("grid").get(0).size());
        assertEquals("road",city.path("grid").get(11).get(8).asText());
        assertTrue(city.path("grid").get(30).get(30).isNull());
    }
    @Test void landRequiresPaymentBeforeBuilding(){
        ObjectNode city=controller.newCity();
        assertThrows(ResponseStatusException.class,()->controller.apply(city,cmd("BUILD",23,11,"road")));
        controller.apply(city,cmd("UNLOCK",null,null,"east"));
        assertEquals(5500,city.path("money").asInt());
        controller.apply(city,cmd("BUILD",23,11,"road"));
        assertEquals("road",city.path("grid").get(11).get(23).asText());
        assertEquals(5420,city.path("money").asInt());
    }
    @Test void productionAndTradeUseInventory(){
        ObjectNode city=controller.newCity();
        controller.apply(city,cmd("BUILD",10,12,"factory"));
        controller.apply(city,cmd("PRODUCE",10,12,"wood"));
        assertEquals(1,city.path("production").path("10,12").size());
        controller.apply(city,cmd("SELL",null,null,"metal"));
        assertEquals(2,city.path("inventory").path("metal").asInt());
    }
    @Test void cannotBuyWithoutFunds(){
        ObjectNode city=controller.newCity();
        city.put("money",0);
        ResponseStatusException error=assertThrows(ResponseStatusException.class,
            ()->controller.apply(city,cmd("BUY",null,null,"wood")));
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY,error.getStatusCode());
    }
}
