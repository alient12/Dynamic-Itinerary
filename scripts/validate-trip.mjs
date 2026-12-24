import fs from 'node:fs';
import {createModel} from '../model-core.mjs';
const path=process.argv[2]||'public/trip.json';
try{
 const model=createModel(JSON.parse(fs.readFileSync(path,'utf8')));
 if(!model.validate(model.fresh()))throw Error('Default schedule cannot be validated');
 console.log('Valid:',model.TRIP.id,'|',model.DAYS.length,'days |',Object.keys(model.ITEMS).length,'activities |',model.TRIP.theme);
}catch(error){console.error(error.message);process.exitCode=1}
