# Comment un ingé son peut-il éditer les morceaux et les sons ? {#edition-mao}

L'ingé son reçoit **les morceaux en MIDI et deux plugins qui contiennent les vrais sons du jeu**. Il renvoie des fichiers `.mid` et `.json`, que le jeu lit directement.

- Les plugins et le jeu sont compilés depuis le même code Faust, donc ils sonnent pareil.
- Chaque morceau a ses fichiers dans `public/tracks/` : les notes, et un fichier de réglages par son.
- Seuls le kick et l'acid sont en Faust pour l'instant. Les autres sons restent dans le code.

@answer scope="État au 22/12/2026 · plugins Mac Apple Silicon · AU validés par auval, VST3 non testés · aucun essai dans une MAO"

@source ableton title="Ableton : Working with MIDI files" url=https://help.ableton.com/hc/en-us/articles/209068169-Working-with-MIDI-files
@source logic title="Logic Pro : Export MIDI regions" url=https://support.apple.com/guide/logicpro/export-midi-regions-lgcp77376cad/mac
@source reaper title="Reaper User Guide" url=https://www.reaper.fm/userguide/ReaperUserGuide786c.pdf
@source cubase title="Cubase : MIDI File Export Options" url=https://www.steinberg.help/r/cubase-pro/15.0/en/cubase_nuendo/topics/preferences/preferences_midi_midi_file_export_options_r.html
@source fl title="FL Studio : Save and export" url=https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/fformats_save_export.htm
@source bitwig title="Bitwig : Exporting MIDI" url=https://www.bitwig.com/userguide/latest/exporting_midi
@source dawproject title="DAWproject" url=https://github.com/bitwig/dawproject
@source faust title="Faust : outils d'export" url=https://github.com/grame-cncm/faust/tree/master-dev/tools/faust2appls
@source juce title="JUCE : licence" url=https://github.com/juce-framework/JUCE/blob/master/LICENSE.md
@source webaudio title="Web Audio API" url=https://webaudio.github.io/web-audio-api/

## Quel chemin suit un morceau, de la MAO au jeu ? {#pipeline}

@workflow id=pipeline-flow title="De la MAO au jeu"
| pack | Pack envoyé | external |
| daw | MAO | external |
| tracks | Dossier tracks | database |
| game | Jeu | frontend |
| pack > daw | |
| daw > tracks | MIDI, JSON |
| tracks > game | lecture | emphasis |

@steps id=pipeline-steps
| s-pack | Pack envoyé | Il contient les 7 morceaux en MIDI, leurs réglages et les plugins Onpa Kick et Onpa Acid. | pipeline-flow | pack |
| s-daw | MAO | L'ingé son importe un `.mid`, met les plugins sur `kick` et `seq`, puis charge les réglages avec Importer. | pipeline-flow | daw |
| s-tracks | Dossier tracks | Tu remplaces `detroit.mid`, `detroit.kick.json` ou `detroit.acid.json` par le fichier reçu. | pipeline-flow | tracks |
| s-game | Jeu | Tu recharges la page : le studio joue la nouvelle version. | pipeline-flow | game |

## Que peut-on modifier aujourd'hui ? {#modifiable}

| Élément | Où | État |
| --- | --- | --- |
| Notes, vélocités, swing, tempo | `<morceau>.mid` | Tous les morceaux {good:Prêt} |
| Son de l'acid, piste `seq` | `<morceau>.acid.json` | Tous les morceaux {good:Prêt} |
| Son du kick | `<morceau>.kick.json` | Detroit, Acid et Minimal {good:Prêt} |
| Kicks de Dub, Ambient, Electro et Industriel | `src/audio/sounds.ts` | À réécrire en Faust {caution:Code} |
| Autres batteries, accords, basse, ostinato, nappes | `src/audio/` | À réécrire en Faust {caution:Code} |
| Filtres et niveaux des 8 sections | `SECTIONS` dans `music.ts` | Communs à tous les morceaux {caution:Code} |

@callout level=warning title="Réglages que le jeu adapte"
| `cutoff`, `resonance` et `filter decay` de l'acid s'entendent tels quels dans la section Groove. Les autres sections les font varier autour de cette base. |
| Le volume du kick est ramené au même maximum dans le jeu. Seul son caractère compte. |
| Le plugin du kick joue toujours en la. Le jeu l'accorde ensuite à chaque morceau. |

## Quelles règles suivre dans le MIDI ? {#regles}

- Garder les noms de piste. Le build refuse un fichier dont une piste a un nom inconnu.
- Rester sur 64 mesures. Le jeu ne lit pas la suite.
- Garder le tempo dans le fichier exporté. Sans lui, le jeu joue à 120 BPM.
- Laisser la piste `target` régulière. C'est le rythme que le joueur entend depuis le drone.
- Ajouter des notes à `sub`, `seq`, `ost` ou aux nappes ne s'entend que dans les sections où leur niveau n'est pas à zéro.

## Quelle MAO exporte bien le MIDI ? {#maos}

| MAO | Export multipiste | À prévoir |
| --- | --- | --- |
| Reaper | Oui, avec tempo et marqueurs[](source:reaper) {good:Le plus simple} | Rien de particulier |
| Cubase | Oui[](source:cubase) | Vérifier les options d'export |
| Logic | Oui, sur les régions sélectionnées[](source:logic) | Fusionner les régions de chaque piste |
| Bitwig | Notes rangées par piste[](source:bitwig) | Vérifier les noms de piste |
| FL Studio | Après une macro de préparation[](source:fl) | Travailler sur une copie |
| Ableton Live | Un seul clip à la fois[](source:ableton) {caution:Contrainte} | Réunir les clips à la main, le jeu lit un seul `.mid` par morceau |

## Pourquoi pas un autre format ? {#formats}

| Format | Raison de l'écarter |
| --- | --- |
| Projet natif ou DAWproject[](source:dawproject) | Les plugins du projet ne tournent pas dans un navigateur {bad:Bloquant} |
| Stems audio complets | Environ 442 Mo décodés par morceau : 9 stems stéréo de 128 s à 48 kHz, en 32 bits flottants[](source:webaudio) {bad:Trop lourd} |
| Sons en WAV | On perd la recette du son : elle ne se règle plus {caution:Écarté} |

## Comment recompiler les plugins ? {#compiler}

```bash title="Avec le compilateur Faust 2.95.5 et les sources de JUCE 9.0.7"
cmake -S faust/plugin -B build-plugins -G Ninja -DCMAKE_BUILD_TYPE=Release -DJUCE=/chemin/JUCE -DFAUST=/chemin/faust
cmake --build build-plugins
```

@prose text="Le build installe les AU et les VST3 dans `~/Library/Audio/Plug-Ins`. Le jeu recompile ses propres versions à chaque lancement et à chaque build[](source:faust)."

@callout level=warning title="Avant une diffusion plus large"
| Les plugins ne sont pas signés avec un compte développeur Apple. macOS peut les bloquer chez la personne qui les reçoit. |
| JUCE est sous licence AGPL ou commerciale[](source:juce). En AGPL, le code source doit accompagner les plugins. |

## Que reste-t-il à faire ? {#ordre}

- [ ] Tester un aller-retour complet dans la MAO de l'ingé son.
- [ ] Réécrire les quatre autres kicks en Faust.
- [ ] Réécrire la basse, l'ostinato et les nappes en Faust.
- [ ] Déplacer les filtres et les niveaux des sections dans le MIDI.
- [ ] Contrôler aussi la durée des morceaux au build.
