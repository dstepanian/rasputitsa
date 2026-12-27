# Sound recordings

`cars.bin` holds the sounds of the cars: 20 engine loops and 13 short sounds, mono, 22,050 Hz, four bits a sample (IMA ADPCM). `src/game/bank.js` unpacks it and `src/game/engine.js` plays the engines.

The recordings come from freesound.org. All were changed for the game: cut, filtered, brought to one engine speed, joined into loops and mixed to mono.

| In the game | Recording | Author | Licence |
| --- | --- | --- | --- |
| UAZ engine | [uaz469_inside_061015](https://freesound.org/people/savvah/sounds/324132/) | savvah | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Niva engine | [sound of car](https://freesound.org/people/dobrymolodec/sounds/187028/) | dobrymolodec | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| GAZ-66 under load | [accelerating](https://freesound.org/people/golovlev.sound/sounds/331336/) | golovlev.sound | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| GAZ-66 start and idle | [t_start1 (Dodge truck V8)](https://freesound.org/people/roscoetoon/sounds/26814/) | roscoetoon | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Starter of the UAZ and the Niva | [startCarMoskwich412](https://freesound.org/people/Zabuhailo/sounds/173062/) | Zabuhailo | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Handbrake | [Käsijarru, henkilöauto / Handbrake, car (Lada 1500 Combi 1981)](https://freesound.org/people/YleArkisto/sounds/316885/) | YleArkisto | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Gear lever | [Reverse Gear Shift on 1990 Volvo 240 Sedan](https://freesound.org/people/j_soundeffects/sounds/636521/) | j_soundeffects | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Horn | [Car Horn](https://freesound.org/people/iainmccurdy/sounds/643125/) | iainmccurdy | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Winch | [SFX Electric ACtuator Under Load 1](https://freesound.org/people/mpuffenbarger/sounds/683806/) | mpuffenbarger | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Door and creaks | [Squeaky Car Door](https://freesound.org/people/coltures/sounds/262325/) | coltures | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Gravel | [gravel road](https://freesound.org/people/seth-m/sounds/341069/) | seth-m | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Mud | [MudSquelch](https://freesound.org/people/ahill86/sounds/207142/) | ahill86 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

The engine recordings are cut into turns of the engine, lined up and laid over each other, so every loop holds whole turns at one steady speed. The scripts are in `tools/sounds`; they need the recordings above, saved under the names used there, and Python with numpy.
