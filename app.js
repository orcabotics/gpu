'use strict';
const $=id=>document.getElementById(id), names=['ORCA 01','ORCA 02'], data=[null,null], esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let only=false,loading=false,first=true,choice=new Set();
const fmt=t=>new Date((t+28800)*1000).toISOString().slice(0,16), time=t=>fmt(t).slice(5).replace('T',' '), now=()=>Math.floor(Date.now()/1000);
async function api(n,payload){
 const r=await fetch('http://127.0.0.1:1867'+(n+1)+'/api',{method:payload?'POST':'GET',headers:{'X-Orca':'1'},body:payload?JSON.stringify(payload):undefined,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(21000)});
 const v=await r.json(); if(!r.ok)throw Error(v.error||'无法连接节点');return v
}
function free(d,c){return !c.users.length&&c.used<32&&c.util<5&&!d.bookings.some(([,i,s,e])=>i===c.i&&s<=d.time&&e>d.time)}
function render(){
 let count=0,total=0,agenda=[];
 $('nodes').innerHTML=names.map((name,n)=>{
 let d=data[n],title='<section><h2><b>0'+(n+1)+'</b> '+name;
 if(!d)return title+'<small>未连接</small></h2><div class="panel">无法读取此节点。请检查 VPN 和 SSH 连接，或查看连接指南。</div></section>';
 let available=d.cards.filter(c=>free(d,c)).length;count+=available;total+=d.cards.length;
 d.bookings.forEach(b=>agenda.push([n,...b]));
 return title+'<small>'+esc(d.me)+' · '+available+' / 8 空闲 · '+time(d.time)+' 更新</small></h2><div class="grid">'+(d.cards.filter(c=>!only||free(d,c)).map(c=>{
 let f=free(d,c),reserved=d.bookings.some(([,i,s,e])=>i===c.i&&s<=d.time&&e>d.time);
 return '<article role="button" tabindex="0" data-n="'+n+'" data-i="'+c.i+'" title="点击预约"><div class="row"><span class="num">GPU 0'+c.i+'</span><span class="tag '+(reserved?'book':f?'free':'')+'">'+(reserved?'已预约':f?'空闲':'使用中')+'</span></div><div class="owner">'+(esc(c.users.join(' · '))||(f?'可用':reserved?'已预约':'检测到占用'))+'</div><div class="row meta"><span>利用率 '+c.util+'%</span><span>'+c.temp+' °C</span></div><div class="track"><i style="width:'+Number(c.util)+'%"></i></div><div class="row meta">显存 '+(c.used/1024).toFixed(1)+' / '+(c.total/1024).toFixed(1)+' GiB</div><div class="track idle"><i style="width:'+100*c.used/c.total+'%"></i></div></article>'
 }).join('')||'<p>当前没有空闲卡</p>')+'</div></section>'
 }).join('');
 $('summary').innerHTML='<span><b>'+total/8+'/2</b>在线</span><span><b>'+(total?count:'—')+'</b>空闲</span><span><b>'+(total?total-count:'—')+'</b>占用或已约</span>';
 $('new').disabled=!total;
 $('schedule').innerHTML=agenda.sort((a,b)=>a[3]-b[3]).map(([n,id,i,s,e,user])=>'<div class="row line"><b>'+names[n]+' · GPU '+i+'</b><span>'+time(s)+' — '+time(e)+'</span><span>'+esc(user)+'</span>'+(user===data[n].me?'<button data-n="'+n+'" data-id="'+id+'">取消预约</button>':'')+'</div>').join('')||(total?'暂无进行中或即将开始的预约':'连接后可查看共享预约');
}
async function update(){
 if(loading)return;loading=true;$('refresh').textContent='同步中…';
 await Promise.all(names.map(async(_,n)=>{try{let v=await api(n);if(v.cards.length!==8||Math.abs(v.time-now())>90)throw Error();data[n]=v}catch{data[n]=null}}));
 render();if(first&&!data.some(Boolean))$('guide').open=true;first=false;
 loading=false;$('refresh').textContent='刷新'
}
function pick(){
 $('pick').innerHTML=Array.from({length:8},(_,i)=>'<button class="'+(choice.has(i)?'primary':'')+'" data-i="'+i+'">'+i+'</button>').join('');
 $('hint').textContent='以 '+(data[+$('node').value]?.me||'离线')+' 的身份预约。正在运行的任务不会被中断。'
}
function book(n,i){
 $('node').innerHTML=names.map((x,j)=>data[j]?'<option value="'+j+'">'+x+'</option>':'').join('');
 $('node').value=n;choice=new Set(i==null?[]:[i]);pick();$('err').textContent='';
 let t=Math.ceil(now()/60)*60;$('start').value=fmt(t);$('end').value=fmt(t+3600);$('modal').showModal()
}
$('node').onchange=()=>{choice.clear();pick()};
$('pick').onclick=e=>{if(e.target.dataset.i!=null){let i=+e.target.dataset.i;choice.has(i)?choice.delete(i):choice.add(i);pick()}};
$('new').onclick=()=>book(data.findIndex(Boolean));
$('nodes').onclick=e=>{let a=e.target.closest('article');if(a)book(+a.dataset.n,+a.dataset.i)};
$('nodes').onkeydown=e=>{if(e.key==='Enter')e.target.click()};
$('close').onclick=()=>$('modal').close();
$('save').onclick=async()=>{
 let ts=k=>Date.parse($(k).value+':00+08:00')/1000;
 $('save').disabled=true;
 try{if(!choice.size)throw Error('请选择 GPU');await api(+$('node').value,{start:ts('start'),end:ts('end'),cards:[...choice]});$('modal').close();await update()}catch(e){$('err').textContent=e.message}finally{$('save').disabled=false}
};
$('schedule').onclick=async e=>{let {id,n}=e.target.dataset;if(id&&confirm('取消这张卡的预约？'))try{await api(+n,{cancel:+id});await update()}catch(err){alert(err.message)}};
$('help').onclick=()=>{$('guide').open=!$('guide').open};
for(let k of ['all','idle'])$(k).onclick=()=>{only=k==='idle';$('all').classList.toggle('primary',!only);$('idle').classList.toggle('primary',only);render()};
$('refresh').onclick=update;
$('nodes').textContent='正在连接本机 SSH 隧道…';update();setInterval(()=>{if(!document.hidden)update()},15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
