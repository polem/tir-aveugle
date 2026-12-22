import './style.css';
import { loadModels } from './render/models';
import { $ } from './util';

// The modules behind boot.ts build the scene as they load, from these models.
loadModels().then(() => import('./boot'), () => $('pick').textContent = 'Le jeu n’a pas pu se charger. Recharge la page.');
