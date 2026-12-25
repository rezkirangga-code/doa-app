/* Sesi umrah: menyiapkan titipan dan doa, lalu dipandu dari miqat sampai tahallul. Semuanya di ponsel ini, tanpa internet.
   Halaman sendiri, terpisah dari app.js. Bacaannya hanya dari umrah-isi.json: jangan mengetik teks Arab di file ini. */
const $=i=>document.getElementById(i),NB='buku Doa & Zikir Haji dan Umrah, Kemenhaj 2026';
/* Putaran atau lintasan yang selesai lebih cepat dari ini ditanyakan dulu. Angka ini perkiraan kami, dan hanya ada di sini. */
const CEPAT=60; // detik
/* Bagian ponselnya (getar, tombol kembali Android, warna jam) ada di src/umrah-native.js. */
const Ponsel=window.NativeUmrah||{pasang(){},bar(){},getar(n){try{navigator.vibrate?.(n)}catch(e){}}};
let D,TH;
let ke=0;const uid=()=>'i'+Date.now().toString(36)+(ke++);
const baru=()=>({v:1,items:[],cara:'sendiri',besar:false,terang:false,luar:false,draf:'',drafku:'',run:false,tahap:0,tiba:false,sub:0,buka:0,taw:{r:1,ph:'bebas',per:{}},sai:{l:1,ph:'bukit',n:0,hijau:false,per:{},ulang:{}},log:[],mulai:0,kira:false,jeda:0,jejak:[]});
/* titipan dibagi rata, berurutan, ke tujuh putaran; yang dipilih untuk sai tidak ikut */
function bagi(s){const t=s.items.filter(i=>!i.dr&&!i.sd&&!i.sa),n=t.length,awal=s.run&&s.tahap===2?s.taw.r:1,m=8-awal;t.forEach((i,j)=>{if(!i.tetap)i.r=awal+(n<=m?Math.round(j*(m-1)/Math.max(1,n-1)):Math.floor(j*m/n))})}
let S=baru(),lembar=null,saat=null,tahanP=0,lepas=null,sibuk=false;
/* Tiap perubahan langsung ditulis ke penyimpanan ponsel (umrah-simpan.js), supaya hitungan tetap ada kapan pun aplikasi tertutup. */
let teksLama='',penuh=false,tunda;
function simpan(){clearTimeout(tunda);const t=JSON.stringify(S);if(t===teksLama)return;teksLama=t;UmrahSimpan.tulis(t).then(()=>{penuh=false},()=>{teksLama='';if(!penuh){penuh=true;roti('Ponselmu tidak bisa menyimpan lagi. Catat putaranmu di kertas juga.')}})}
const simpanNanti=()=>{clearTimeout(tunda);tunda=setTimeout(simpan,300)};/* saat mengetik */
/* Untuk "Kembali": tiap langkah hanya mencatat hitungan dan keadaan bunga (urutan, putaran, sudah didoakan), bukan tulisannya. Dulu tulisannya ikut
   disalin; dengan ratusan titipan, penyimpanan ponsel penuh dan tandanya hilang. Pengaturan layar, cara berdoa, dan doa yang baru ditambah tidak ikut mundur. */
const catat=()=>{const{jejak,items,luar,besar,terang,cara,draf,drafku,...x}=S;jejak.push({...JSON.parse(JSON.stringify(x)),items:items.map(i=>[i.id,i.r,i.dr,i.sd,i.kb,i.sa,i.tetap,i.ls])});if(jejak.length>30)jejak.shift()};
const mundur=()=>{const j=S.jejak.pop();if(!j)return;sibuk=false;const ada=new Map(S.items.map(i=>[i.id,i])),L=[];for(const[id,...a]of j.items)if(ada.has(id)){const[r,dr,sd,kb,sa,tetap,ls]=a.map(x=>x??undefined);L.push({...ada.get(id),r,dr,sd,kb,sa,tetap,ls});ada.delete(id)}S={...S,...j,items:[...L,...ada.values()]};saat=null;gambar()};
const TAHAP=[['Miqat','Berniat ihram bersama pembimbingmu.'],['Masuk Masjidil Haram','Simpan ponselmu dulu. Buka lagi di depan pintu.'],['Tawaf',"Mulai di garis dari sudut Ka'bah, tempat batu berbingkai perak, ke arah lampu hijau."],['Maqam Ibrahim','Keluar pelan-pelan dari putaran, lalu cari tempat yang longgar.'],['Zamzam','Air zamzam tersedia di banyak tempat di masjid.'],['Safa dan Marwah','Ikuti papan arah ke Safa.'],['Tahallul','Sebentar lagi selesai.'],['Selesai','']];

/* ---------- pemandangan ---------- */
let hidupTerus=0,tutupAtas=[];const peta=$('peta'),KAM={rumah:[0,-34,470],tawaf:[0,-16,452],lihat:[0,-46,360],masuk:[0,-30,560],peta:[0,60,900],maqam:[143,84,250],zamzam:[-112,120,260],safa:[-262,300,330],marwah:[262,300,330],jalan:[0,176,860],yamani:[0,-14,530],akhir:[0,-20,470]};
const RUTE={1:[[-90,540],[-20,470],[0,410]],2:[[0,230],[26,170],[0,116]],3:[[20,110],[70,150],[143,128]],4:[[143,128],[30,185],[-122,164]],5:[[-122,164],[-250,215],[-360,322]],6:[[330,352],[290,420],[350,470]]};
let kam=[...KAM.rumah],kamT=null,kamA=null,lapis=document.createElement('canvas'),lapisK='',O={},md='siang',lukisL=0;
/* tempat bunga di cincin: jangan tersembunyi di balik Ka'bah */
function letak(r,j,n){const h=Math.asin(70/R(r-1))*180/Math.PI,p1=180-h-24,p2=248-180-h,u=(j+.5)/n*(p1+Math.max(0,p2));return pol(R(r-1),u<p1?24+u:180+h+(u-p1))}
function ukur(){const a=$('app'),w=a.clientWidth,h=Math.max(120,Math.round($('papan').offsetTop+34)),d=Math.min(2,devicePixelRatio||1);if(peta.width!==Math.round(w*d)||peta.height!==Math.round(h*d)){peta.width=Math.round(w*d);peta.height=Math.round(h*d);peta.style.height=h+'px';lapisK=''}return[w,h,d]}
function susun(){const run=S.run,t=S.tahap,taw=run&&S.tiba&&t===2,sai=run&&S.tiba&&t===5&&S.sub>=2,akhir=run&&t===7,o={label:[],bunga:[],tutup:tutupAtas};md=$('app').classList.contains('siang')?'siang':'malam';
 o.miq=run&&t===0;const nm=!run?'rumah':akhir?'akhir':!S.tiba?(t===1?'masuk':'peta'):['rumah',S.sub?'lihat':'masuk',S.taw.ph==='yamani'?'yamani':'tawaf','maqam','zamzam',sai?(S.sai.ph==='bukit'?(S.sai.l%2?'safa':'marwah'):'jalan'):'safa','marwah'][t];
 o.gerbang=run&&t===1?(S.sub?0:S.tiba?1.25:1):0;o.cincin=!o.miq&&t!==1;o.kini=!run?0:akhir||t>2?8:taw?S.taw.r:0;o.taw=taw&&S.sub===1;o.yam=taw&&S.taw.ph==='yamani';
 const c=o.taw?kiniTaw():null;if(nm!=='jalan'&&o.cincin&&nm!=='safa'&&nm!=='marwah')for(let r=1;r<=7;r++){const L=S.items.filter(i=>i.dr?i.dr===r:!i.sd&&!i.sa&&i.r===r);L.forEach((i,j)=>{const[x,y]=letak(r,j,L.length);o.bunga.push({x,y,i,on:!!i.dr,kini:c&&c.id===i.id})})}
 if(taw){const f=o.bunga.find(b=>b.kini);o.kamu=S.sub===0?pol(R(0)+20,2):o.yam?pol(R(S.taw.r-1),274+tahanP*84):f?[f.x+20,f.y+8]:pol(R(S.taw.r-1),c?12:252);if(f&&f.x>0)o.kamu=[f.x-20,f.y+8];o.label.push([o.yam?84:88,o.yam?88:118,'Hajar Aswad',0,46],[-128,92,'Rukun Yamani',-62,-8,'#22706B']);if(S.sub===1&&!o.yam)o.label.push([0,166,'Lampu hijau',null,null,'#23753F'],[116,-104,'Hijr Ismail',58,-26])}
 if(sai){const m=S.sai.l%2===1;if(S.sai.ph==='bukit'){o.kamu=[m?-360:360,330];o.ks=1.35;o.arah=Math.atan2(-600,m?360:-360)}else{const L=antreSai(1),q=L.filter(i=>!sudahSai(i)).length;let f=S.sai.hijau?(m?.33:.67):L.length?.1+.7*(1-q/L.length):.5;f+=(1-f)*tahanP;o.kamu=[(m?-1:1)*(320-640*f),356];o.ks=1.9;o.arah=m?0:Math.PI}if(S.sai.ph==='jalan'||m)o.label.push([-360,290,'Safa']);if(S.sai.ph==='jalan'||!m)o.label.push([360,290,'Marwah']);if(S.sai.ph==='jalan')o.label.push([-120,226,'Lampu hijau',null,null,'#23753F'])}
 if(run&&!S.tiba&&RUTE[t]&&t!==1){o.rute=RUTE[t]}
 if(run&&S.tiba&&t===3)o.label.push([143,166,'Maqam Ibrahim']);if(run&&S.tiba&&t===4)o.label.push([-122,186,'Zamzam']);if(run&&!S.tiba&&t===2)o.label.push([0,146,'Mulai di sini']);if(run&&t===5&&!sai)o.label.push([-360,276,'Safa']);
 O=o;hidupTerus=0;kamera(nm);lukisL=0}
function kamera(n){if(kamT===n)return;const awal=kamT===null;kamT=n;if(lambat||awal){kam=[...KAM[n]];kamA=null;return}kamA={a:[...kam],b:KAM[n],m:performance.now()}}
/* 30 gambar per detik. Ponsel yang tidak kuat turun ke 15, lalu berhenti bergerak. */
let laju=34,henti=0,ukurN=0,ukurT=0,tsLalu=0;
const diam=()=>lambat||!laju;
function ukurLaju(ts){const j=ts-tsLalu;tsLalu=ts;if(kamA||diam()||j>500){ukurN=ukurT=0;return}ukurT+=j;if(++ukurN<90)return;if(ukurT/ukurN>28){laju=laju===34?67:0;henti=ts/1000}ukurN=ukurT=0}
function lukis(ts){const kd=kamA?0:laju||34;if(ts-lukisL<kd)return;lukisL=ts;const[w,h,d]=ukur(),c=peta.getContext('2d');if(kamA){const x=Math.min(1,(ts-kamA.m)/1000),e=x<.5?4*x**3:1-((-2*x+2)**3)/2;kam=kamA.a.map((v,i)=>v+(kamA.b[i]-v)*Math.max(0,e));if(x>=1){kam=[...kamA.b];kamA=null}}
 const t=lambat?0:laju?ts/1000:henti;c.setTransform(d,0,0,d,0,0);if(O.miq){miqat(c,w,h,md,t);return}
 const Kc={x:kam[0],y:kam[1]+17*kam[2]/w,z:w/kam[2]},k=[kam,w,h,md].join();if(kamA)latar(c,w,h,Kc,md);else{if(lapisK!==k){lapis.width=peta.width;lapis.height=peta.height;const q=lapis.getContext('2d');q.setTransform(d,0,0,d,0,0);latar(q,w,h,Kc,md);lapisK=k}c.setTransform(1,0,0,1,0,0);c.drawImage(lapis,0,0);c.setTransform(d,0,0,d,0,0)}
 hidup(c,w,h,Kc,md,O,t)}
function putar(ts){if(!document.hidden&&!saat&&!S.jeda){ukurLaju(ts);if(!diam()||kamA||hidupTerus<=6){lukis(ts);if(diam())hidupTerus++}}requestAnimationFrame(putar)}
new ResizeObserver(()=>{lukisL=0;hidupTerus=0}).observe($('papan'));document.fonts?.ready.then(()=>hidupTerus=0);

/* ---------- antrean doa ---------- */
const kiniTaw=()=>{const r=S.taw.r;if(S.cara==='pilihan'&&!S.taw.per[r])return{k:'per',x:D.putaran[r-1],j:'putaran '+r};return S.items.find(i=>!i.dr&&!i.sd&&!i.sa&&i.r===r)||null};
const legSai=i=>i.ls||((S.items.indexOf(i)%7)+1),sudahSai=i=>i.k==='tit'?!!i.sd:!!S.sai.ulang[S.sai.l+i.id];
const antreSai=semua=>S.items.filter(i=>i.k==='tit'?(!i.dr&&(semua||!i.sd)&&(i.sd?i.sd===S.sai.l:true)):legSai(i)===S.sai.l);
const kiniSai=()=>{const l=S.sai.l;if(S.cara==='pilihan'&&!S.sai.per[l])return{k:'per',x:D.lintasan[l-1],j:'lintasan '+l};return antreSai().find(i=>!sudahSai(i))||null};
const mulaiSai=()=>{S.mulai=Date.now();S.kira=false;S.items.filter(i=>i.k!=='tit').forEach((i,n)=>{i.ls=n%7+1})};
const getar=n=>Ponsel.getar(n);
/* Tandanya disimpan dulu, baru kartunya bergerak. Selama itu ketukan lain tidak dihitung. */
function sudah(){if(sibuk)return;const c=S.tahap===2?kiniTaw():kiniSai();if(!c)return;catat();if(c.k==='per'){(S.tahap===2?S.taw.per:S.sai.per)[S.tahap===2?S.taw.r:S.sai.l]=1}else if(S.tahap===2)c.dr=S.taw.r;else if(c.k==='tit')c.sd=S.sai.l;else S.sai.ulang[S.sai.l+c.id]=1;simpan();getar(12);const o=$('isi').querySelector('.org');if(o&&!lambat){sibuk=true;o.classList.add('pergi');const beres=()=>{if(!sibuk)return;if(lepas){setTimeout(beres,80);return}/* jangan mengganti tombol yang sedang ditahan */sibuk=false;gambar()};setTimeout(beres,260)}else gambar()}
function nanti(){const c=S.tahap===2?kiniTaw():kiniSai();if(!c||c.k==='per'||sibuk)return;catat();const i=S.items.indexOf(c);if(S.tahap===2&&S.taw.r<7){c.r++;c.tetap=1}else{S.items.splice(i,1);S.items.push(c)}gambar();roti(S.tahap===2&&S.taw.r<7?'Dipindah ke putaran berikutnya.':'Ditaruh di urutan belakang.')}
const pukul=t=>{const d=new Date(t);return`${String(d.getHours()).padStart(2,'0')}.${String(d.getMinutes()).padStart(2,'0')}`},lamanya=d=>d==null?'':d<60?d+' detik':Math.round(d/60)+' menit';
function tutup(paksa){const taw=S.tahap===2,n=taw?S.taw.r:S.sai.l,kini=Date.now(),d=Math.round((kini-S.mulai)/1000);if(!paksa&&d>=0&&d<CEPAT){buka('cepat',d);return}
 sibuk=false;penuh=false;catat();S.log.push({w:taw?'t':'s',n,jam:kini,lama:S.kira||d<0?null:d});S.mulai=kini;S.kira=false;
 if(taw){const sisa=S.items.filter(i=>!i.dr&&!i.sd&&!i.sa&&i.r===n);if(n<7){sisa.forEach(i=>i.r=n+1);S.taw.r++;S.taw.ph='bebas'}else{S.tahap=3;S.tiba=false;S.sub=0}saat={n,pindah:n<7?sisa.length:0,taw:1}}
 else{if(n<7){S.sai.l++;S.sai.ph='bukit';S.sai.n=0;S.sai.hijau=false}else{S.tahap=6;S.tiba=false;S.sub=0}saat={n}}
 getar(Array.from({length:n*2-1},(_,i)=>i%2?130:90));gambar()}

/* ---------- potongan layar ---------- */
const IK={kembali:'M15 5l-7 7 7 7',pilihan:'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',nanti:'M5 6l6 6-6 6M13 6l6 6-6 6',kata:'M5 6h14v9H11l-4 4v-4H5z',cari:'M12 21c4-5 6-8 6-11a6 6 0 1 0-12 0c0 3 2 6 6 11zM12 12a2 2 0 1 0 0-4a2 2 0 0 0 0 4',lampu:'M9 3h6v18H9zM12 7v10',tanya:'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 18v.2'};
const ik=n=>svgE(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IK[n]}"/></svg>`);
const p=(s,c)=>E('p',c?{class:c}:{},s),pil=x=>E('span',{class:'pill '+x.t},({quran:"Qur'an",sahih:'Sahih',hasan:'Hasan',atsar:'Atsar sahabat'})[x.t]+(x.by?` (${x.by})`:'')+' · '+x.ref);
const baca=x=>[E('p',{class:'ar'+(x.ar.includes('ۚ')?' w':''),lang:'ar'},x.ar),p(x.tr,'tr'),p(x.arti),pil(x.pill)];
const bt=(s,f,c='')=>E('button',{class:'bt '+c,onclick:f},s),tepi=(s,f,i)=>E('button',{class:'tepi',onclick:e=>{e.stopPropagation();f()}},i&&ik(i),s);
const baris=(...k)=>E('div',{class:'baris bw'},k),dua=(a,b)=>E('div',{style:'display:grid;grid-template-columns:1fr 1fr;gap:8px'},a,b);
const bagiJempol=(a,f,l)=>E('div',{style:'display:grid;grid-template-columns:minmax(0,1fr) 58px;gap:8px;align-items:center'},a,E('button',{class:'bt','aria-label':l,style:'padding:0;display:grid;place-items:center',onclick:f},(()=>{const s=ik('tanya');s.setAttribute('style','width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round');return s})()));
function tahan(judul,ket,n=0){const b=E('button',{class:'bt tahan'},E('i'),E('b',{},judul),E('small',{},ket),hitung(n||'',n?n-1:0));let m=0,a=0,jadi=0;const DUR=lambat?500:900;
 const up=()=>{if(!m||jadi)return;const x=(performance.now()-m)/DUR;cancelAnimationFrame(a);m=0;tahanP=0;lepas=null;b.style.setProperty('--h',0);b.classList.remove('penuh');susun();if(x<.95)roti('Tahan sampai penuh. Ini mencegah salah hitung.')};
 const f=()=>{if(!b.isConnected){m=0;tahanP=0;lepas=null;return}tahanP=Math.min(1,(performance.now()-m)/DUR);b.style.setProperty('--h',tahanP);b.classList.toggle('penuh',tahanP>.5);susun();if(tahanP>=1){jadi=1;m=0;tahanP=0;lepas=null;selesai()}else a=requestAnimationFrame(f)};
 const dn=()=>{if(m||jadi)return;m=performance.now();lepas=up;getar(8);a=requestAnimationFrame(f)};let selesai=()=>tutup();b.atur=g=>{selesai=g;return b};
 b.onpointerdown=e=>{if(e.button)return;try{b.setPointerCapture(e.pointerId)}catch(x){}dn()};b.onpointerup=b.onpointercancel=up;b.oncontextmenu=e=>e.preventDefault();
 b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)dn()}};b.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();up()}};b.onclick=e=>{if(e.detail===0&&!m&&!jadi)selesai()};return b}
let rt;function roti(s){document.querySelectorAll('.roti').forEach(e=>e.remove());const e=E('div',{class:'roti',role:'status',style:`bottom:max(calc(122px + var(--sb)),${$("jempol").offsetHeight+10}px)`},s);$('app').append(e);clearTimeout(rt);rt=setTimeout(()=>e.remove(),2800)}
const isiTit=i=>i.rh||!i.t?'Tidak menuliskan isi doanya. Allah mengetahuinya.':i.t,untuk=i=>i.u&&i.u!=='Diriku'?'Untuk '+i.u.charAt(0).toLowerCase()+i.u.slice(1).replace(/ku$/,'nya'):'Titipan';
const kartu=(i,atas,nama,isi,ket,satu,mekar)=>E('div',{class:'tum'+(satu?' satu':'')},E('div',{class:'org'},bunga(i,mekar),E('div',{},atas&&E('small',{},atas),p(nama,nama.length>16?'nm pj':'nm')),isi&&p(isi,isi.length>90?'kt pj':'kt'),ket&&!(isi.length>90&&S.run&&!lembar)&&E('div',{class:'ket'},ket)));
function kartuDoa(c,sisa){const kata=()=>buka('kata');
 if(!c)return{eb:'Waktu luang',isi:[p('Doa dari hatimu','nm'),p('Tidak perlu kata-kata indah. Pelan saja, Allah mendengar.','dt'),baris(tepi('Beri aku kata-kata',kata,'kata'))]};
 if(c.k==='per')return{eb:c.x.n,ketuk:1,isi:[...baca(c.x),p(`Dipilih dari ${c.j} di ${NB}, halaman ${c.x.hal}. Membacanya khusus di sini bukan sunnah.`,'h')]};
 const alat=baris(tepi('Nanti saja',nanti,'nanti'),tepi('Beri aku kata-kata',kata,'kata'));
 if(c.k==='tit')return{eb:'Doakan',ketuk:1,luas:isiTit(c).length>90,isi:[kartu(c,untuk(c),c.n||'Seseorang',isiTit(c),'Ketuk setelah mendoakannya',sisa<2),alat]};
 if(c.k==='tema')return{eb:'Untukmu sendiri',ketuk:1,isi:[kartu(c,'Doamu',TH[c.t].n,'“'+TH[c.t].contoh+'”','Ketuk setelah berdoa',sisa<2),alat]};
 return{eb:'Untukmu sendiri',ketuk:1,isi:[kartu(c,'Doamu','Permintaanmu',c.t,'Ketuk setelah berdoa',sisa<2),alat]}}
const LURUS={
0:[()=>({eb:'Talbiyah',isi:[...baca(D.texts.talbiyah),p('Ulangi sepanjang jalan menuju Makkah.','h')]})],
1:[()=>({eb:'Saat masuk',isi:baca(D.texts.masuk)}),()=>({eb:"Saat melihat Ka'bah",isi:[p('Berhenti sebentar.','nm'),p('Kami tidak menemukan bacaan khusus yang bisa kami pastikan di sini. Berdoalah dengan kata-katamu sendiri.','dt')]})],
3:[()=>({eb:'Dibaca sekali',isi:baca(D.texts.maqam)}),()=>({eb:'Shalat dua rakaat',lanjut:'Aku sudah shalat',isi:[p('Letakkan ponselmu.','nm'),p('Dalam riwayat ini disebut Al-Kafirun dan Al-Ikhlas.','dt'),p('Perawinya sendiri ragu apakah bagian ini langsung dari Nabi ﷺ.','h'),pil({t:'sahih',ref:'HR. Muslim 1218'})]})],
4:[()=>({eb:'Sebelum minum',lanjut:'Aku sudah minum',isi:[p('Sebut satu permintaan.','nm'),p('“Air zamzam itu sesuai dengan tujuan diminumnya.”','dt'),pil({t:'sahih',by:'al-Albani',ref:'HR. Ibnu Majah 3062'}),p('Para ulama hadis berbeda pendapat tentang kekuatan riwayat ini.','h'),E('div',{class:'bw'},tepi('Beri aku kata-kata',()=>buka('kata')))]})],
6:[()=>({eb:'Memotong rambut',lanjut:'Umrahku selesai',isi:[p('Cukur atau pendekkan.','nm'),p('Nabi ﷺ mendoakan orang yang mencukur rambutnya, lalu juga orang yang memendekkannya. Perempuan cukup memotong sedikit ujung rambut.','dt'),pil({t:'sahih',ref:'HR. Bukhari 1727'})]})]};

const tit=()=>S.items.filter(i=>i.k==='tit');
function layar(){
 if(!S.run){const t=tit().length,a=S.items.length-t,k=(j,s,f)=>E('button',{onclick:f},E('b',{},j),E('span',{},s));
  return{siang:1,kunci:'rumah',isi:[E('h2',{style:'font-size:1.8em;font-weight:300'},'Siapkan umrahmu'),E('div',{class:'kart'},
   k('Titipan doa',t?t+' orang':'Belum ada',()=>buka('titipan')),k('Doaku sendiri',a?a+' doa':'Belum ada',()=>buka('doaku')),k('Cara berdoa',CARA[S.cara][0],()=>buka('cara')),k('Tempat lain','Hijr Ismail dan Madinah',()=>buka('lain')))],jempol:[bt('Mulai umrah',()=>{navigator.storage?.persist?.().catch(()=>{});catat();S.run=true;S.tahap=0;S.tiba=false;gambar()},'p')]}}
 const t=S.tahap;
 if(t===7)return layarAkhir();
 if(!S.tiba)return{kunci:'jalan'+t,luas:t===2,eb:t?'Berikutnya':'Mulai dari sini',isi:[p(TAHAP[t][0],'nm'),p(TAHAP[t][1],'dt'),t===2&&gbrGaris(),t===2&&tepi('Cara mengenali garisnya',()=>buka('hajar'),'cari')],jempol:[bt('Aku sudah di sini',()=>{catat();S.tiba=true;S.sub=0;gambar()},'p')]};
 if(t===2){if(S.sub===0)return{kunci:'latih',eb:'Dua gerakan saja',isi:[E('div',{},p('Ketuk','nm'),p('setelah mendoakan seseorang.','dt')),E('div',{},p('Tahan','nm'),p('setiap kali sejajar dengan Hajar Aswad.','dt')),tepi('Di mana garis Hajar Aswad?',()=>buka('hajar'),'cari')],jempol:[tahan('Tahan untuk mulai','saat sejajar Hajar Aswad',1).atur(()=>{catat();S.sub=1;S.mulai=Date.now();S.kira=false;saat={n:0,taw:1};getar(90);gambar()})]};
  const r=S.taw.r,hit=[r,'Putaran'];if(S.taw.ph==='yamani')return{kunci:'y'+r,hit,luas:1,eb:'Dari Rukun Yamani sampai Hajar Aswad',isi:[...baca(D.texts.rabbana),baris(tepi('Garis Hajar Aswad',()=>buka('hajar'),'cari'),tepi('Belum sampai',()=>{catat();S.taw.ph='bebas';gambar()}))],jempol:[tahan(r===7?'Tahan: tawaf selesai':`Tahan: putaran ${r} selesai`,'saat sejajar Hajar Aswad',r)]};
  const c=kiniTaw(),q=S.items.filter(i=>!i.dr&&!i.sd&&!i.sa&&i.r===r).length,n0=q+S.items.filter(i=>i.dr===r).length,k=S.cara==='tenang'&&c&&!S.buka?{eb:'Berdoalah dengan tenang',isi:[p('Doa dari hatimu','nm'),p(`${q} doa menunggu di putaran ini.`,'dt'),baris(tepi('Tampilkan',()=>{S.buka=1;gambar()}))]}:kartuDoa(c,q);
  return{...k,hit,kunci:'t'+r+(c?.id||c?.k||'')+(S.buka||''),kanan:q&&c?.k!=='per'&&S.cara!=='tenang'?`${n0-q+1} dari ${n0} di putaran ini`:'',jempol:[bagiJempol(bt(['Sampai di Rukun Yamani',E('small',{},'sudut sebelum Hajar Aswad')],()=>{sibuk=false;catat();S.taw.ph='yamani';getar(12);gambar()},c?'':'p'),()=>buka('yamani'),'Di mana Rukun Yamani?')]}}
 if(t===5&&S.sub>=2){const l=S.sai.l,dari=l%2?'Safa':'Marwah',ke=l%2?'Marwah':'Safa',hit=[l,'Lintasan'];
  if(S.sai.ph==='bukit'){const n=S.sai.n,m=E('div',{class:'manik','aria-label':`Bagian ${n+1} dari 5`},[0,1,2,3,4].map(i=>E('i',{class:(i<n?'a ':i===n?'k ':'')+(i%2?'d':'')}))),maju=()=>{catat();if(n<4)S.sai.n++;else S.sai.ph='jalan';getar(12);gambar()},jl=()=>{catat();S.sai.ph='jalan';gambar()};
   return{kunci:'b'+l+n,hit,ketuk:maju,eb:n%2?'Sekarang berdoalah':`Dzikir ke-${n/2+1} dari 3`,kanan:'Di '+dari,isi:n%2?[m,p('Dengan kata-katamu.','nm'),p('Menghadap kiblat. Tidak perlu terburu-buru.','dt'),baris(tepi('Beri aku kata-kata',()=>buka('kata'),'kata'))]:[m,...baca(D.texts.bukit),p('Menghadap kiblat. Ketuk setelah selesai.','h')],jempol:[bt('Berjalan ke '+ke,jl,n===4?'p':'')]}}
  const c=kiniSai(),k=S.sai.hijau?{eb:'Di antara lampu hijau',isi:[...baca(D.hijau),p(D.hijau.asal,'h')]}:kartuDoa(c,antreSai().filter(i=>!sudahSai(i)).length),hj=tepi(S.sai.hijau?'Sudah lewat lampu hijau':'Aku di lampu hijau',()=>{S.sai.hijau=!S.sai.hijau;gambar()},'lampu');hj.classList.add('lampu');
  return{...k,hit,kunci:'j'+l+(c?.id||c?.k||'')+S.sai.hijau,kanan:'Menuju '+ke,jempol:[hj,tahan(l===7?'Tahan: sai selesai':`Tahan: lintasan ${l} selesai`,'saat tiba di '+ke,l)]}}
 const A=t===5?[()=>({eb:'Sekali saja, saat mendekati Safa',isi:baca(D.texts.safa1)}),()=>({eb:'Lalu',isi:baca(D.texts.safa2),lanjut:'Naik ke Safa'})]:LURUS[t],x=A[S.sub]();
 return{...x,kunci:'l'+t+S.sub,kanan:t===5?'':TAHAP[t][0],jempol:[bt(x.lanjut||'Lanjut',()=>{catat();if(t===5||S.sub<A.length-1){S.sub++;if(t===5&&S.sub===2)mulaiSai()}else{S.tahap++;S.tiba=S.tahap===7;S.sub=0}gambar()},'p')]}}
const brs=(i,j,s,n,f,m)=>E('button',{class:'brs',onclick:f},i?bunga(i,m):svgE('<svg viewBox="0 0 1 1" aria-hidden="true"></svg>'),E('b',{},j),E('span',{},s),E('em',{},n));
function layarAkhir(){const b=tit().filter(i=>!i.dr&&!i.sd),s=tit().filter(i=>i.dr||i.sd);
 return{kunci:'akhir'+b.length,eb:'Alhamdulillah',isi:[p(b.length?`Masih ada ${b.length} titipan.`:s.length?'Semua titipan sudah kamu doakan.':'Umrahmu selesai.','nm'),b.length?p('Ketuk namanya setelah mendoakan. Di mana pun kamu sekarang.','h'):null,E('div',{},b.map(i=>brs(i,i.n||'Seseorang',isiTit(i),'Doakan',()=>{catat();i.sd=8;getar(12);gambar()})),s.map(i=>brs(i,i.n||'Seseorang',i.dr?'Didoakan di putaran '+i.dr:i.sd<8?'Didoakan di lintasan '+i.sd:'Didoakan setelah umrah','',()=>buka('satu',i),1)))],jempol:[dua(bt('Mulai lagi',()=>buka('ulang')),bt('Ke beranda',keBeranda,'p'))]}}

/* ---------- lembar ---------- */
const CARA={sendiri:['Kata-kataku sendiri','Nama dan doamu muncul satu per satu.'],pilihan:['Dengan doa pilihan','Tiap putaran dibuka satu doa pendek dari Al-Qur\'an atau hadis, lalu nama-nama.'],tenang:['Tenang saja','Layar hampir kosong. Nama muncul kalau kamu minta.']};
let kataI=0;
/* "Rina: doanya" menjadi nama dan doa. Jam ("10:30") dan tautan ("https://") bukan nama. */
function urai(s){const o=[];for(let l of s.split('\n')){l=l.replace(/^\u200e?\[?\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4},? +\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?[AP]M)?\]?(?: ?-)? */i,'').trim();if(!l)continue;const m=l.match(/^([^:]{1,32}):(?!\/\/)\s*(.+)$/);o.push(m&&!/\d:\d/.test(l.slice(m[1].length-1,m[1].length+2))?{n:m[1].trim(),t:m[2]}:{n:'',t:l})}return o}
const tempat=i=>i.dr||i.sd?'Didoakan':i.sa?'Sai':'Putaran '+i.r;
/* Tempat lain: tidak ada urutannya */
const TEMPAT=[
['Hijr Ismail',()=>[p("Nabi ﷺ menyuruh ‘Aisyah shalat di sini ketika ia ingin shalat di dalam Ka'bah, karena Hijr adalah bagian dari Ka'bah."),pil({t:'hasan',ref:'HR. Abu Dawud 2028',by:'al-Albani: hasan sahih'}),p('Kalau penuh, jangan memaksakan diri.')]],
['Masuk Masjid Nabawi',()=>[...baca(D.texts.masuk),p('Satu shalat di masjid ini lebih utama daripada seribu shalat di masjid lain, kecuali Masjidil Haram.'),pil({t:'sahih',ref:'HR. Ibnu Majah 1406',by:'al-Albani'})]],
['Raudhah',()=>[p('“Antara rumahku dan mimbarku ada satu taman dari taman-taman surga.”','kt'),pil({t:'sahih',ref:'HR. Bukhari 1196'}),p('Tidak ada bacaan khusus di sini. Shalat dan berdoalah dengan kata-katamu sendiri.'),bt('Buka daftar doaku',()=>buka('doaku'))]],
['Salam kepada Nabi ﷺ',()=>[p('Ucapkan salam dengan suara pelan. Beliau bersabda bahwa salam yang diucapkan kepada beliau akan beliau jawab.'),pil({t:'hasan',ref:'HR. Abu Dawud 2041',by:'al-Albani'}),p('Saat meminta, mintalah hanya kepada Allah.','h')]],
["Makam Baqi'",()=>[p('Baqi‘ adalah pemakaman di dekat Masjid Nabawi. Banyak sahabat Nabi ﷺ dimakamkan di sana.'),p('Nabi ﷺ mengucapkan salam dan doa ini saat datang ke sana. Ikuti aturan masuk yang berlaku.'),...baca(D.texts.baqi),p('Terjemahan: buku Doa & Zikir Kemenhaj 2026, halaman 201.','h')]],
['Masjid Quba',()=>[p('Orang yang bersuci di tempat tinggalnya, lalu datang ke Masjid Quba dan shalat di dalamnya, mendapat pahala seperti pahala umrah.'),pil({t:'sahih',ref:'HR. Ibnu Majah 1412',by:'al-Albani'}),p('Jadi, berwudhulah di hotel sebelum berangkat.')]],
['Keluar masjid',()=>[...baca(D.texts.keluar)]]];
const LB={
titipan(){const per=[...tit()].sort((a,b)=>(a.sa?9:a.r||0)-(b.sa?9:b.r||0)),ta=E('textarea',{id:'f-tit','aria-label':'Tempel titipan doa',placeholder:'Tempel di sini, satu titipan per baris.\nRina: kesehatan anaknya',value:S.draf||'',oninput:e=>{S.draf=e.target.value;simpanNanti()}});
 return[E('h2',{},'Titipan doa'),per.length?p('Tiap bunga satu titipan. Bunganya mekar setelah kamu doakan.','h'):null,E('div',{},per.map(i=>brs(i,i.n||'Tanpa nama',isiTit(i),tempat(i),()=>buka('satu',i),i.dr||i.sd))),E('h3',{},'Dapat titipan lewat obrolan?'),ta,bt('Masukkan',()=>{const o=urai(ta.value);if(!o.length){roti('Tempel dulu titipannya.');return}for(const x of o){const id=uid();S.items.push({id,b:x.n||id,k:'tit',...x})}S.draf='';bagi(S);gambar();roti(o.length+' titipan masuk.')}),bt('Selesai',()=>buka(),'p')]},
satu(i){const sls=i.dr||i.sd,kembali=S.tahap===7?null:'titipan';return[E('div',{style:'display:grid;min-height:190px'},kartu(i,untuk(i),i.n||'Tanpa nama',isiTit(i),null,1,sls)),...sls?[p(di(i),'h')]:[p('Kapan kamu mendoakannya?','h'),E('div',{class:'tuj'},[1,2,3,4,5,6,7].map(r=>E('button',{'aria-label':'Putaran '+r,'aria-pressed':String(!i.sa&&i.r===r),onclick:()=>{i.r=r;i.sa=0;i.tetap=1;gambar()}},r))),p('Angka adalah putaran tawaf.','h'),E('div',{class:'cara'},E('button',{'aria-pressed':String(!!i.sa),onclick:()=>{i.sa=i.sa?0:1;if(!i.sa){i.tetap=0;bagi(S)}gambar()}},E('b',{},'Saat sai'),E('span',{},'Di antara Safa dan Marwah')))],dua(bt('Hapus',()=>{S.items=S.items.filter(x=>x.id!==i.id);bagi(S);buka(kembali)}),bt('Selesai',()=>buka(kembali),'p'))]},
doaku(){const ta=E('textarea',{id:'f-ku','aria-label':'Doaku sendiri',style:'min-height:3.6em',placeholder:'Misalnya: supaya Ibu bisa jalan lagi',value:S.drafku||'',oninput:e=>{S.drafku=e.target.value;simpanNanti()}});return[E('h2',{},'Apa yang paling ingin kamu minta?'),ta,bt('Tambahkan',()=>{if(!ta.value.trim())return;S.items.push({id:uid(),k:'aku',t:ta.value.trim()});S.drafku='';bagi(S);gambar()}),S.items.filter(i=>i.k==='aku').map(i=>brs(i,i.t,'','Hapus',()=>{S.items=S.items.filter(x=>x!==i);gambar()})),p('Belum tahu? Pilih yang dekat dengan hatimu.','h'),E('div',{class:'keping'},D.themes.map(t=>{const a=S.items.find(i=>i.k==='tema'&&i.t===t.id);return E('button',{'aria-pressed':String(!!a),onclick:()=>{if(a)S.items=S.items.filter(x=>x!==a);else S.items.push({id:uid(),k:'tema',t:t.id});bagi(S);gambar()}},t.n)})),bt('Selesai',()=>buka(),'p')]},
cara(){return[E('h2',{},'Cara berdoa'),E('div',{class:'cara'},Object.entries(CARA).map(([k,[j,d]])=>E('button',{'aria-pressed':String(S.cara===k),onclick:()=>{S.cara=k;S.buka=0;gambar()}},E('b',{},j),E('span',{},d)))),p('Nabi ﷺ tidak menentukan doa untuk tiap putaran. Doa pilihan diambil dari '+NB+', dan boleh dilewati.','h'),bt('Selesai',()=>buka(),'p')]},
kata(){const t=D.themes[kataI%D.themes.length],x=t.x&&D.texts[t.x];return[E('h2',{},t.n),p('“'+t.contoh+'”','kt'),x&&baca(x),t.asal&&p(t.asal+' Di sini kami sarankan sebagai doa umum.','h'),dua(bt('Yang lain',()=>{kataI++;gambar();$('app').querySelector('.lembar')?.scrollTo(0,0)}),bt('Aku pakai ini',()=>buka(),'p'))]},
menu(){const j=S.tahap===2&&S.sub===1||S.tahap===5&&S.sub>=2;return[E('h2',{},'Pilihan'),j&&bt('Ragu sudah berapa kali?',()=>buka('ragu')),j&&bt('Jeda dulu, misalnya mau shalat',()=>{lembar=null;S.jeda=Date.now();gambar()}),S.run&&bt('Cara berdoa: '+CARA[S.cara][0],()=>buka('cara')),S.run&&bt(S.terang?'Layar gelap':'Layar terang, untuk siang hari',()=>{S.terang=!S.terang;gambar()}),bt(S.besar?'Huruf biasa':'Huruf besar',()=>{S.besar=!S.besar;gambar()}),S.run&&bt('Tempat lain',()=>buka('lain')),S.run&&S.tahap<7&&bt('Ke beranda',keBeranda),bt('Tutup',()=>buka(),'p')]},
ragu(){const taw=S.tahap===2,L=S.log.filter(x=>x.w===(taw?'t':'s')),n=taw?S.taw.r:S.sai.l,nm=taw?'Putaran':'Lintasan',ubah=d=>{const m=n+d;if(m<1||m>7)return;catat();/* mulainya tidak diketahui lagi */S.mulai=Date.now();S.kira=true;S.log=S.log.filter(x=>x.w!==(taw?'t':'s')||x.n<m);if(taw){S.items.forEach(i=>{if(!i.dr&&!i.sd&&!i.sa&&i.r<=n)i.r=m});S.taw.r=m;S.taw.ph='bebas'}else{S.sai.l=m;S.sai.ph='jalan'}gambar()};
 return[E('h2',{},`Menurut catatan: ${nm.toLowerCase()} ${n}`),L.length?E('div',{},L.map(x=>E('div',{class:'brs'},hitung(x.n,x.n),E('b',{},nm+' '+x.n),E('span',{},'selesai pukul '+pukul(x.jam)),E('em',{},lamanya(x.lama))))):p('Belum ada yang selesai.'),p('Cocokkan dengan ingatanmu dan teman serombongan. Kalau tetap ragu, ikuti arahan pembimbingmu.','h'),dua(bt('Kurangi satu',()=>ubah(-1)),bt('Tambah satu',()=>ubah(1))),bt('Sudah benar',()=>buka(),'p')]},
yamani(){return[E('h2',{},'Di mana Rukun Yamani?'),E('div',{class:'sudut',innerHTML:`<svg viewBox="0 0 360 216" role="img" aria-label="Ka'bah dari atas. Dari Hajar Aswad, lewati Hijr Ismail, lalu sampai di Rukun Yamani."><defs>${grd('gym',[gbrP().m[0],gbrP().m[1]])}</defs><g color="#23281C"><rect width="360" height="216" rx="22" fill="url(#gym)"/><g fill="none" stroke="#94702C" stroke-opacity=".2"><circle cx="180" cy="104" r="64"/><circle cx="180" cy="104" r="92"/></g><path d="M258 104A78 78 0 1 0 180 182" fill="none" stroke="#FFD98A" stroke-opacity=".6" stroke-width="11" stroke-linecap="round"/><path d="M258 104A78 78 0 1 0 180 182" fill="none" stroke="#8A6420" stroke-width="3" stroke-dasharray=".1 8" stroke-linecap="round"/><path d="M170 173L181 182L170 191" fill="none" stroke="#22706B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M184 66L230 112 184 158 138 112Z" opacity=".2"/><path d="M180 58L226 104 180 150 134 104Z" fill="#12120E"/><path d="M180 66L218 104 180 142 142 104Z" fill="#24241F" stroke="#D9A441" stroke-width="2.4"/><path d="M136 91A30 30 0 0 1 167 61" fill="none" stroke="#A89D82" stroke-width="8" stroke-linecap="round"/><path d="M136 90A30 30 0 0 1 166 60" fill="none" stroke="#FFFDF5" stroke-width="5" stroke-linecap="round"/><path d="M135 105L180 150" stroke="#2F8F89" stroke-width="5" stroke-linecap="round"/><circle cx="226" cy="104" r="7.5" fill="#E3E8E8" stroke="#727B7D" stroke-width="1.5"/><circle cx="226" cy="104" r="3.2" fill="#21120C"/><circle cx="180" cy="150" r="15" fill="#2F8F89" opacity=".28"/><circle cx="180" cy="150" r="8.5" fill="#22706B" stroke="#fff" stroke-width="2.5"/><text x="268" y="109">Hajar Aswad</text><text x="112" y="38" text-anchor="end">Hijr Ismail</text><text x="180" y="207" text-anchor="middle" style="font-weight:600">Rukun Yamani</text></g></svg>`}),p('Sudut terakhir sebelum kamu kembali ke Hajar Aswad.','dt'),p('Lewati dulu Hijr Ismail, dinding rendah yang melengkung. Setelah itu berjalanlah sepanjang satu sisi Ka\'bah. Sudut di ujung sisi itu adalah Rukun Yamani.'),gbrBeda(),p('Di Rukun Yamani, kain penutup Ka\'bah terbuka sehingga batu dindingnya terlihat. Tidak ada bingkai perak.'),p('Terlewat? Tekan saja tombolnya saat ingat. Hitungan putaran tidak berubah.','h'),bt('Mengerti',()=>buka(),'p')]},
hajar(){return[E('h2',{},'Di mana garis Hajar Aswad?'),gbrGaris(),p('Garisnya keluar miring dari sudut Ka\'bah, memotong lingkaran tawaf, sampai ke lampu hijau. Kamu sejajar saat sudut itu tepat di kirimu dan lampu tepat di kananmu.','dt'),p('Batunya ada di sudut dekat pintu emas Ka\'bah. Kalau tertutup kerumunan, atau kamu di lantai atas, cari lampu hijau di dinding masjid.'),p('Lampu hijau di tempat sai punya arti lain.','h'),bt('Mengerti',()=>buka(),'p')]},
cepat(d){const n=S.tahap===2?'putaran '+S.taw.r:'lintasan '+S.sai.l;return[E('h2',{},'Baru '+d+' detik'),p(`Biasanya satu ${n.split(' ')[0]} lebih lama. Sudah selesai ${n}?`,'dt'),bt('Belum, tadi salah tekan',()=>buka(),'p'),bt('Ya, sudah selesai',()=>{lembar=null;tutup(1)})]},
lain(){return[E('h2',{},'Tempat lain'),p('Hijr Ismail di Makkah, lalu tempat-tempat di Madinah. Buka sesuai tempat yang kamu datangi. Tidak ada urutannya.','h'),E('div',{class:'cara'},TEMPAT.map(([j],i)=>E('button',{onclick:()=>buka('tempat',{id:i})},E('b',{},j)))),bt('Selesai',()=>buka(),'p')]},
tempat({id}){const[j,isi]=TEMPAT[id];return[E('h2',{},j),...isi(),bt('Kembali',()=>buka('lain'),'p')]},
ulang(){return[E('h2',{},'Mulai lagi dari awal?'),p('Nama dan doamu tetap ada. Tandanya dikosongkan.'),bt('Ya, mulai lagi',()=>{S={...baru(),items:polos(),cara:S.cara,besar:S.besar,terang:S.terang};bagi(S);buka()},'p'),bt('Batal',()=>buka())]}};
const polos=()=>S.items.map(({id,b,k,n,t,u,rh,kab,sa})=>({id,b,k,n,t,u,rh,kab,sa}));
const di=i=>i.dr?'Didoakan di putaran '+i.dr:i.sd<8?'Didoakan di lintasan '+i.sd:'Didoakan setelah umrah';
function buka(n,a){$('app').querySelector('.roti')?.remove();lembar=n?[n,a]:null;gambar()}

/* ---------- gambar ---------- */
let kunciL='',lembarL='';
function gambar(){hidupTerus=0;
 const x=layar(),I=$('isi'),J=$('jempol'),baruL=x.kunci!==kunciL;kunciL=x.kunci;
 const sg=!!(x.siang||S.terang);Ponsel.bar(sg);$('app').className='app'+(S.besar?' besar':'')+(sg?' siang':'');
 const kt=typeof x.ketuk==='function'?x.ketuk:x.ketuk?sudah:null;
 I.replaceChildren(...[x.eb&&E('div',{class:'eb'},E('span',{},x.eb),x.kanan&&E('span',{},x.kanan)),...x.isi.flat().filter(Boolean)].filter(Boolean));
 if(kt){I.setAttribute('role','button');I.tabIndex=0;I.setAttribute('aria-label',I.innerText)}else{I.removeAttribute('role');I.removeAttribute('tabindex');I.removeAttribute('aria-label')}
 I.onclick=kt?e=>{if(!e.target.closest('button'))kt()}:null;I.onkeydown=kt?e=>{if(e.target===I&&(e.key==='Enter'||e.key===' ')){e.preventDefault();kt()}}:null;
 J.replaceChildren(...x.jempol);const pj=[...I.querySelectorAll('.ar')].some(a=>a.textContent.length>60);$('main').className='main'+(pj||x.luas?' luas':/^(rumah|akhir|t\d|j\d)/.test(x.kunci)?' sedang':'')+(/^j\d/.test(x.kunci)?' jalan':'');const gs=()=>I.classList.toggle('geser',I.scrollHeight-I.clientHeight-I.scrollTop>6);I.onscroll=gs;requestAnimationFrame(gs);
 $('bar').replaceChildren(!S.run||S.jejak.length?E('button',{'aria-label':'Kembali',onclick:S.run?mundur:keBeranda},ik('kembali')):E('span'),x.hit?E('div',{class:'hit'},hitung(x.hit[0],x.hit[0]-1),E('span',{},E('b',{},x.hit[1]+' '+x.hit[0]),'dari 7')):E('span'),E('button',{'aria-label':'Pilihan',onclick:()=>buka('menu')},ik('pilihan')));
 if(baruL){I.scrollTop=0;I.classList.remove('masuk');void I.offsetWidth;I.classList.add('masuk')}
 tutupAtas=[...$('bar').children].filter(e=>e.offsetWidth).map(e=>[e.offsetLeft+14,e.offsetLeft+14+e.offsetWidth,$('bar').offsetTop+e.offsetTop+e.offsetHeight]);susun();const A=$('atas'),k=[];
 if(saat){const z=saat,taw=z.taw,lagi=taw&&z.n<7||z.n===0;k.push(E('button',{class:'saat',onclick:()=>{saat=null;gambar()}},hitung(z.n||1,z.n),lagi?[E('span',{class:'ar',lang:'ar'},D.texts.takbir.ar),E('span',{class:'nm'},'Putaran '+(z.n+1))]:[E('span',{class:'nm'},taw?'Tawaf selesai':z.n===7?'Sai selesai':'Lintasan '+(z.n+1)),E('span',{class:'dt'},taw||z.n===7?'Alhamdulillah.':'Kamu di '+((z.n+1)%2?'Safa':'Marwah')+'.')],z.n?E('span',{class:'getar','aria-hidden':'true'},Array.from({length:z.n},(_,i)=>E('i',{style:`animation-delay:${.15+i*.2}s`}))):null,z.n?E('span',{class:'h'},`Ponsel bergetar ${z.n} kali`):null,z.pindah?E('span',{},z.pindah+' doa ikut pindah ke putaran ini.'):null,E('span',{class:'h'},'Ketuk untuk lanjut')))}
 if(S.jeda)k.push(E('div',{class:'saat'},p('Dijeda di '+(S.tahap===2?'putaran '+S.taw.r:'lintasan '+S.sai.l),'nm'),p('Hitungan dan doamu tersimpan. Shalatlah dulu.','dt'),p('Setelah shalat, tanya pembimbingmu dari mana kamu melanjutkan.','h'),bt('Lanjutkan',()=>{S.mulai+=Date.now()-S.jeda;S.jeda=0;gambar()},'p')));
 if(lembar){const nm=lembar[0]+(lembar[1]?.id||''),ls=$('app').querySelector('.lembar'),y=nm===lembarL&&ls?ls.scrollTop:0,isi=LB[lembar[0]](lembar[1]).flat(2).filter(Boolean),l=E('div',{class:'lembar',role:'dialog','aria-modal':'true','aria-label':isi[0].textContent,style:nm===lembarL?'animation:none':null},isi);k.push(E('div',{class:'tirai',onclick:e=>{if(e.target===e.currentTarget){buka()}}},l));queueMicrotask(()=>{l.scrollTop=y;if(nm!==lembarL){l.tabIndex=-1;l.focus({preventScroll:true})}lembarL=nm})}else lembarL='';
 $('main').inert=!!(saat||S.jeda||lembar);A.replaceChildren(...k);simpan()}
/* ---------- keluar, tombol kembali, mulai ---------- */
/* Beranda ada di halaman lain. Tunggu sampai semuanya tersimpan, baru pindah. */
async function keBeranda(){S.luar=true;simpan();await UmrahSimpan.selesai();location.replace('index.html#beranda')}
/* Tombol kembali Android: menutup lembar, lalu menyimpan aplikasi ke belakang. Selama umrah, tombol itu tidak pernah mengubah hitungan
   atau tanda; untuk itu ada "Kembali" di layar. */
const INDUK={satu:'titipan',tempat:'lain'};
Ponsel.pasang({
 kembali(){if(lembar){buka(lembar[0]==='satu'&&S.tahap===7?null:INDUK[lembar[0]]);return true}if(saat){saat=null;gambar();return true}if(S.run&&S.tahap<7)return false;keBeranda();return true},
 /* Pengingat dzikir tidak memotong umrah yang sedang berjalan. */
 pengingat(apa){if(S.run&&S.tahap<7)return;try{sessionStorage.setItem('buka',apa)}catch(e){}keBeranda()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lembar)buka()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){lepas?.();if(D)simpan()}});
(async()=>{
 let x;try{[D,x]=await Promise.all([fetch('umrah-isi.json').then(r=>r.json()),UmrahSimpan.baca()])}
 /* Jangan mulai dari nol: itu bisa menimpa catatan yang sebenarnya masih ada. */
 catch(e){$('isi').replaceChildren(p('Catatan umrahmu belum bisa dibaca.','nm'),p('Catatannya tidak dihapus. Tutup aplikasi ini, lalu buka lagi.','dt'));$('jempol').replaceChildren(bt('Coba lagi',()=>location.reload(),'p'));return}
 TH=Object.fromEntries(D.themes.map(t=>[t.id,t]));if(x?.v===1)S={...baru(),...x,luar:false};gambar();requestAnimationFrame(putar);
})();
