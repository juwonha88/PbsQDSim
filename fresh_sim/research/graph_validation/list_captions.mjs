import fs from 'node:fs';
for(const id of ['gaas','inas','review','ganI','ganII']){
 const d=JSON.parse(fs.readFileSync(`fresh_sim/research/graph_validation/${id}_source.json`,'utf8'));
 console.log('\n=== '+id+' ===');
 for(const p of d.pages)for(const c of p.captions)console.log('PDF '+p.pdf_page+' FIG '+c.number+': '+c.text_excerpt.replace(/\s+/g,' ').slice(0,850));
}
