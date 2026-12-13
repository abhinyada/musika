import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const source=name=>fileURLToPath(new URL('../src/'+name+'.js',import.meta.url))
const core=['audio','render','atmosphere','landscapes','environments'].map(source)
const muxers=['webm-muxer','mp4-muxer'].map(name=>require.resolve(name))
const files=[...core,...muxers,source('encode'),source('export')]
function read(path){return fs.readFileSync(path,'utf8')}
function combine(app){
  const shared=core.map(read).join('\n;\n')
  const notice=['LICENSE','THIRD-PARTY-NOTICES.txt'].map(file=>read(new URL('../'+file,import.meta.url))).join('\n')
  const worker=['/*! '+notice+' */',...muxers.map(read),shared,read(source('encode'))].join('\n;\n')
  const program=JSON.stringify(worker).replaceAll('<','\\u003c')
  return ["'use strict'",shared,'const exportProgram='+program,app,read(source('export'))].join('\n;\n')
}
export default {files,combine}
