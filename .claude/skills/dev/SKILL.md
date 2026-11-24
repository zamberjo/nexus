---
name: dev
description: "Reglas y gotchas no obvios para proyectos con arquitectura hexagonal/Clean Architecture — no explica los conceptos base (eso ya se sabe), solo criterios, heurísticas y trampas concretas. No es específico de un proyecto."
---

# Arquitectura hexagonal — reglas y gotchas

## Regla de dependencia

Nada en application/presentation debe depender de una clase concreta de infrastructure sin pasar por un puerto de domain.

## Puertos

- Métodos de puerto devuelven Result/Either (o lanzan error tipado) — nunca `None` silencioso para un fallo esperado.
- Nombra el puerto por la necesidad de negocio, no por el mecanismo de hoy (`AuthenticatorPort.authenticate(...)`, no `HmacVerifierPort.verify(...)`) — el mecanismo cambia, la necesidad no.
- No conflates dos necesidades de negocio distintas en un mismo puerto aunque ambas "suenen" a lo mismo (dos autenticaciones de actores distintos, con sistemas externos distintos) — actor distinto o sistema externo distinto = puerto distinto.
- Repositorio: no hagas upsert implícito en un único `save(...)`. Si el caller ya sabe si crea o actualiza, expón `create`/`update` separados; `update` sobre algo inexistente es un fallo explícito, no un create silencioso.
- Puerto nuevo → probarlo primero contra el adaptador real (ver Tests). Un fake solo se justifica local al test que fuerza un fallo que el adaptador real no produce hoy.
- La traducción de excepciones no modeladas de un adaptador a `Failure` es responsabilidad del propio adaptador, no de application. Un caso de uso nunca envuelve la llamada a un puerto en `try/except` "por si acaso" — si el adaptador puede fallar de un modo no cubierto por su tipo de retorno, es el adaptador quien lo captura y traduce dentro de su propio método; application solo hace `match`/`.do()` sobre el Result resultante.
- Logear el `Failure` de un puerto también es del adaptador, no de application. Un caso de uso no hace `match`/`case Failure` solo para logear; si el paso es best-effort, `.map()` sobre el Result que importa basta.

## Patrones a aplicar

- **SOLID** — más allá de lo que ya cubren las demás secciones (SRP en "extrae una clase" de Organización, OCP en la clasificación de errores, DIP en Puertos): ISP — si un puerto acumula métodos que solo usa un subconjunto de sus consumidores, divídelo en puertos más pequeños. LSP — todas las implementaciones de un puerto deben cumplir el mismo contrato *semántico* (mismo significado de éxito/fallo), no solo la misma firma; un adaptador que "cumple el tipo" pero cambia el significado rompe a cualquiera que dependa del puerto sin que el type-checker lo detecte.
- **Entity** — identidad por id, no por atributos. Si usas un dataclass sin más, el `__eq__` por defecto compara todos los campos — eso es semántica de value object, no de entity. Si necesitas comparar entidades, hazlo explícito (igualdad propia por `.id`, o `eq=False` + `__eq__` a medida); no asumas que `==` hace lo correcto por defecto.
- **`| None` en entidades** — suelen ser una fuente de problemas fuerte: la falta de un dato produce errores de lógica de dominio que no se detectan hasta que los datos ya están persistidos. Reserva `X | None` para ausencias que el negocio admite de verdad; si el dato es requerido, el tipo no debe permitirlo — falla en la fábrica/construcción, no en el save.
- **Value object** — sin identidad, igualdad estructural (todos los atributos), siempre inmutable. Aquí sí encaja el `__eq__`/`frozen` por defecto de un dataclass.
- **Inmutabilidad de entidades y value objects** — las transiciones de estado devuelven una instancia nueva (`replace`/copy), nunca mutan in-place. No testees que la inmutabilidad "funciona" (eso ya lo garantiza el lenguaje si está bien declarada) — testea la transición en sí: qué estado produce, cuándo falla.
- **Factory / builder** — cuando construir algo implica derivar valores (ids, timestamps) o garantizar invariantes en el momento de creación, usa un método de fábrica con nombre (`Entity.open(...)`) en vez de dejar esos detalles al caller vía un constructor "desnudo". Reserva el builder fluido para cuando el número de combinaciones de parámetros opcionales lo justifique — con pocos parámetros, una fábrica o el constructor normal bastan.
- **Specification** — si un predicado de negocio se usa en más de un sitio (un filtro de query y una validación, por ejemplo) o se combina con otros (and/or/not), encapsúlalo como su propio objeto/función en vez de duplicar la expresión booleana en cada sitio.
- **Policy (reglas de negocio)** — si una regla es lo bastante compleja o puede variar independientemente de la entidad/caso de uso que la aplica, sácala a su propio objeto en vez de embeberla inline — se testea y se cambia sin tocar quien la invoca.
- **Repository** — el puerto vive en domain y solo habla en entidades/value objects de dominio; nunca debe filtrarse un tipo de persistencia (fila de ORM, cursor de DB) al otro lado del puerto. El mapeo entre la fila real y la entidad de dominio vive en el adaptador, no en el caso de uso. (Ver también "Puertos" arriba: create/update explícitos, no upsert implícito.)
- **Railway** y **Ports & Adapters** — ver "Handlers / railway" y "Regla de dependencia"/"Puertos" en esta misma página.

## Errores

- Cada motivo de fallo distinto es un tipo de error distinto. Nunca `bool` ni una excepción genérica (`ValueError`/`Exception`) como señal de control — un tipo genérico puede colarse desde cualquier otro sitio y ser mal clasificado por quien lo consume.
- Un error de parsing de un protocolo externo puede vivir junto a los de dominio SI algo *fuera* de su adaptador necesita distinguirlo por tipo (pattern matching desde otro módulo). Si no, se queda local al adaptador. Criterio: "¿alguien hace pattern matching sobre esto desde otro módulo?", no "¿quién lo produce?".
- Un único punto de clasificación error → respuesta, extensible por `case` nuevo (open/closed: no tocar la orquestación al añadir un tipo). El caso no-clasificado: log a `error` (no `warning`), con su propio mensaje — no reutilizar el `reason`/mensaje de otro caso concreto, o un olvido de clasificar se disfraza de otra cosa en vez de notarse.
- No captures excepciones no modeladas para convertirlas en éxito silencioso. Deben propagar y ser ruidosas (500, traceback) — si no, un bug real queda escondido detrás de un "todo OK".

## Handlers / railway

- Encadena solo los pasos que de verdad determinan la respuesta (p. ej. autenticar → parsear), un único match al final. No metas ahí pasos "best-effort" (bookkeeping que nunca debería cambiar la decisión) — en una cadena plana, un fallo en cualquier paso tumba TODA la cadena, así que un paso best-effort compartiendo cadena con el gate real puede acabar cambiando una decisión que no debería cambiar.
- Si hay varios casos, estructura en niveles: orquestador (el gate real) → dispatch simple que no puede fallar → método de caso con su propio railway interno (fallo local, no se propaga si es best-effort) → pasos independientes testeables por separado.

## Organización

- Casos de uso: inyección por constructor, sin estado propio más allá de eso, un único método de entrada, construidos una vez en el punto de composición — nunca dentro de un handler.
- Inyección explícita por constructor, no service locator/contenedor global — las dependencias se ven en el `__init__`, no se rastrean en un sitio aparte.
- Agrupa por feature mientras el volumen lo permita (un fichero por superficie de API con sus DTOs/mapeos/handler juntos); separa por tipo de artefacto (`routes/`, `dto/`...) solo cuando el fichero por feature ya sea demasiado grande, no por defecto.
- Extrae una clase propia cuando un grupo de métodos tiene sus propias dependencias (no todas las del resto) y se puede testear sin las dependencias ajenas — sin que tenga que cambiar el contrato público de quien la contiene.
- No toda orquestación sube a application: si depende del vocabulario de un protocolo externo concreto y no hay hoy una segunda vía de entrada que la necesite, puede quedarse en el adaptador como su propia clase. Sube a application cuando es neutral de protocolo o la necesita más de un adaptador. Nunca inline dentro del handler.
- Nombra un método por TODO lo que hace, no solo por su responsabilidad principal: `_persist(id)` que en realidad hace get-or-create (crea si no existe) miente sobre una rama entera de su comportamiento. Si el método tiene una rama condicional que crea/actualiza implícitamente, el nombre debe reflejarlo (`_get_or_create_...`), aunque quede más largo.

## Tests

- E2E por defecto contra el adaptador real, no contra fakes, mientras el coste sea razonable. Un unit test que solo repite lo que ya prueba un e2e es peso muerto: se rompe igual, sin probar la integración real.
- Unit/fake solo cuando: (a) un fallo que ningún adaptador real produce hoy y hay que inyectar a propósito, (b) construir un estado que montar la app completa no aporta nada, (c) una regla de dominio pura sin I/O no reflejada en ningún otro test. El fake vive local al test que lo necesita, no en un fixture compartido.
- Tests agrupados por escenario en clases: docstring de clase = qué regla de negocio agrupan, docstring de método = flujo (qué se hace, en qué orden, qué se espera) — el docstring es la documentación, el nombre del método no tiene que cargarla entera. Builder fluido solo si el setup tiene muchas combinaciones de parámetros opcionales.
- No fabriques un fake solo para forzar cobertura de un guard inalcanzable por el flujo real (p. ej. porque una capa anterior ya filtra ese caso) — documenta por qué y déjalo así.
