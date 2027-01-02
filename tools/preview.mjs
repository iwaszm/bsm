import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
http.createServer(async(req,res)=>{
 try{
  const {pathname,search}=new URL(req.url,'http://localhost')
  if(pathname==='/display'){
    const r=await fetch('http://127.0.0.1:8787/display'+search,{headers:{cookie:req.headers.cookie||''}})
    for(const key of ['content-type','cache-control','set-cookie'])if(r.headers.has(key))res.setHeader(key,r.headers.get(key))
    res.writeHead(r.status)
    return res.end(Buffer.from(await r.arrayBuffer()))
  }
  if(pathname.startsWith('/api/')){
    const opts={}
    if(req.method!=='GET'){
      if(pathname!=='/api/favorites'||req.method!=='POST'){res.writeHead(405);return res.end()}
      if(req.headers.origin!=='http://'+req.headers.host){res.writeHead(403);return res.end()}
      opts.method='POST'
      opts.headers={'content-type':req.headers['content-type']||'',origin:req.headers.origin}
      opts.body=req
      opts.duplex='half'
    }
    const r=await fetch('http://127.0.0.1:8787'+pathname+search,opts)
    res.writeHead(r.status,{'content-type':'application/json'})
    return res.end(Buffer.from(await r.arrayBuffer()))
  }
  const file=pathname==='/'?'index.html':pathname.slice(1)
  if(file==='cards.css'){
    res.setHeader('content-type','text/css; charset=utf-8')
    return res.end(await fs.readFile('web/cards.css'))
  }
  if(!/^(index\.html|js\/[\w.-]+\.m?js)$/.test(file))throw Error()
  res.setHeader('content-type',file.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
  res.end(await fs.readFile(path.join('web',file)))
 }catch{res.writeHead(404);res.end()}
}).listen(Number(process.env.PORT||3000),'127.0.0.1')
