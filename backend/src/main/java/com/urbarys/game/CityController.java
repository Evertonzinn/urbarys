package com.urbarys.game;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Validated
@RequestMapping("/api/v1/cities")
class CityController {
    record Command(@NotNull UUID requestId,@NotNull Long expectedRevision,@NotBlank String type,
                   Integer x,Integer y,String item) {}
    record City(UUID id,long revision,JsonNode state) {}
    private final CityRepository repository;
    private final CityEngine engine;
    private final ObjectMapper json;

    CityController(CityRepository repository,CityEngine engine,ObjectMapper json){
        this.repository=repository;this.engine=engine;this.json=json;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public City create(Principal principal){
        return repository.create(principal.getName(),engine.newCity());
    }

    @GetMapping
    public List<City> list(Principal principal){
        return repository.list(principal.getName());
    }

    @GetMapping("/{id}")
    public City get(@PathVariable UUID id,Principal principal){
        return repository.get(id,principal.getName(),false)
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping("/{id}/commands")
    @Transactional
    public City command(@PathVariable UUID id,@Valid @RequestBody Command action,Principal principal){
        City locked=repository.get(id,principal.getName(),true)
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
        var saved=repository.recorded(id,action.requestId());
        if(saved.isPresent()){
            try{return json.readValue(saved.get(),City.class);}
            catch(com.fasterxml.jackson.core.JsonProcessingException exception){
                throw new IllegalStateException("Invalid stored response",exception);
            }
        }
        if(locked.revision()!=action.expectedRevision())
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Revision conflict");
        ObjectNode next=(ObjectNode)locked.state().deepCopy();
        engine.apply(next,action);
        City result=new City(id,locked.revision()+1,next);
        repository.update(result);
        repository.record(id,action.requestId(),result);
        return result;
    }
}
