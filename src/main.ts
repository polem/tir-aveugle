import './style.css';
import { loadModels } from './render/models';

// The modules behind boot.ts build the scene as they load, from these models.
loadModels().then(() => import('./boot'));
