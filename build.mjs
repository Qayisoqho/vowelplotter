import fs from 'node:fs'
import {build} from 'esbuild'
import {compile} from '@vue/compiler-dom'
import * as I from 'lucide'
import ot from 'opentype.js'
const read=path=>fs.readFileSync(path,'utf8')
fs.mkdirSync('dist',{recursive:true})
// Use the very workbooks that ship in 示例与模板, without reading local files at runtime.
const demoBooks=Object.fromEntries(['双元音示例.xlsx','三元音示例.xlsx'].map(file=>[file,fs.readFileSync('assets/'+file).toString('base64')]))
const fonts={},licenses=[]
for(const [key,stem] of Object.entries({'Charis SIL':'CharisSIL','Gentium Plus':'GentiumPlus','Andika':'Andika'})){
  const p='assets/'+stem+'-Regular.ttf'
  fonts[key]=fs.readFileSync(p).toString('base64')
  const license=ot.loadSync(p).names.license.en
  if(!license.includes('Open Font License'))throw Error('Font license')
  licenses.push(key+'\n'+license)
}
const template=read('src/view.html').replace(/<!-- @(tone-[a-z]+) -->/g,(_,id)=>read('src/'+id+'.html'))
const iconKeys=[...new Set(Array.from(template.matchAll(/['"]([A-Z][A-Za-z0-9]*)['"]/g),m=>m[1]).filter(n=>I[n]))]
for(const m of template.matchAll(/<Icon name="(\w+)"/g))if(!I[m[1]])throw Error(m[1]+' icon missing')
const icons=Object.fromEntries(iconKeys.map(k=>[k,I[k]]))
const {code}=compile(template,{mode:'module',hoistStatic:true,prefixIdentifiers:true,whitespace:'condense',cacheHandlers:true})
const bundle=await build({
 entryPoints:['src/app.ts'],bundle:true,write:false,platform:'browser',target:['chrome103','firefox108','safari16'],minify:true,legalComments:'inline',format:'iife',
 plugins:[{name:'ui',setup(b){
   b.onResolve({filter:/ui\.generated\.js$/},arg=>({path:arg.path,namespace:'view'}))
   b.onLoad({filter:/.*/,namespace:'view'},()=>({contents:code,resolveDir:process.cwd()}))
 }}],
 define:{'process.env.NODE_ENV':'"production"','__VUE_OPTIONS_API__':'true','__VUE_PROD_DEVTOOLS__':'false','__VUE_PROD_HYDRATION_MISMATCH_DETAILS__':'false','ICONS':JSON.stringify(icons),'FONT_BYTES':JSON.stringify(fonts),'DEMO_BOOKS':JSON.stringify(demoBooks)}
})
const script=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const page='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>Vowel Plotter · 元音与声调绘图</title><link rel="icon" href="data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="none" stroke="#315ffe" stroke-width="3" d="M5 11L20 29L35 11"/><g fill="#315ffe"><circle cx="5" cy="11" r="5"/><circle cx="20" cy="29" r="5"/><circle cx="35" cy="11" r="5"/></g></svg>')+'"><style>'+read('src/style.css')+'</style></head><body><div id="app"><noscript>请在浏览器中启用 JavaScript。</noscript></div><script>'+script+'</script></body></html>'
fs.writeFileSync('dist/Vowel Plotter.html',page)
const included=new Set()
function scan(lib){
  let p
  try{p=fs.realpathSync(lib)}catch{return}
  if(included.has(p)||!fs.existsSync(p+'/package.json'))return
  included.add(p)
  const pkg=JSON.parse(read(p+'/package.json'))
  const files=fs.readdirSync(p).filter(n=>/^(licen[cs]e|notice|copying)([.\-_]|$)/i.test(n))
  licenses.push(pkg.name+' '+pkg.version+'  '+pkg.license+'\n'+files.map(n=>read(p+'/'+n)).join('\n'))
  if(!files.length)console.warn('No license file: '+pkg.name)
  for(const name of Object.keys(pkg.dependencies||{}))scan(p+'/'+(pkg.name.startsWith('@')?'../../':'../')+name)
}
for(const name of Object.keys(JSON.parse(read('package.json')).dependencies))scan('node_modules/'+name)
fs.writeFileSync('dist/第三方许可.txt','\ufeffVowel Plotter · Third-party software and font notices\n\n'+licenses.join('\n\n'+'-'.repeat(70)+'\n\n'))
fs.copyFileSync('GUIDE.txt','dist/使用说明.txt')
console.log('Vowel Plotter offline build',page.length,'chars',iconKeys.length,'icons',included.size,'packages')
