import {parentPort,workerData} from 'node:worker_threads';
import {execute} from './service.mjs';
try{parentPort.postMessage({result:await execute(workerData)});}catch(error){parentPort.postMessage({error:error.message});}
