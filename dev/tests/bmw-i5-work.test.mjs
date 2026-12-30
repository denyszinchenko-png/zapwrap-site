import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = file => readFileSync(new URL('../../' + file, import.meta.url),'utf8');
const slug = '2025-bmw-i5-black-edition-chrome-delete-naples';
const route = '/work/' + slug + '/';
const data = JSON.parse(read('work/projects.json'));
const project = data.projects.find(p => p.slug === slug);

test('BMW i5 is one real portfolio project discoverable in both relevant categories', () => {
  assert.equal(data.projects.filter(p => p.slug === slug).length,1);
  assert.equal(project.published,true);
  assert.equal(project.filmCode,'HG12');
  for (const cat of ['chrome-delete','partial-wrap']) assert.ok(project.categories.includes(cat));
  const catalog = read('work/index.html');
  for (const cat of ['chrome-delete','partial-wrap']) assert.ok(catalog.includes(`data-filter="${cat}"`));
  assert.match(catalog,/data-cats="chrome-delete partial-wrap exotics-luxury"/);
  assert.equal(catalog.split(`href="${route}"`).length - 1,1);
  const service = read('chrome-delete-naples/index.html');
  assert.ok(service.split('<!-- recent-builds:start -->')[1].split('<!-- recent-builds:end -->')[0].includes(route));
  for (const file of ['index.html','es/index.html','ru/index.html','uk/index.html','he/index.html']) {
    assert.equal(read(file).split(`href="${route}"`).length-1,2);
  }
});

test('case has real photo files, correct canonical and separate inspection prefill links', () => {
  const html = read('work/'+slug+'/index.html');
  assert.ok(html.includes(`rel="canonical" href="https://zapwrapnaples.com${route}"`));
  assert.equal(project.photos.length,5);
  for(const photo of project.photos) {
    for(const suffix of ['','-w'+photo.w]) assert.ok(existsSync(new URL('../../assets/'+project.photoDir+'/'+photo.file+suffix+'.webp',import.meta.url)));
    assert.ok(html.includes(photo.alt));
  }
  for (const cat of ['chrome-delete','partial-wrap']) assert.ok(html.includes(`service=${cat}&amp;film=3M%202080%20High%20Gloss%20Black%20(HG12)#book`));
  assert.ok(html.includes('written quote after an in-person inspection'));
  assert.equal(read('sitemap.xml').split(`<loc>https://zapwrapnaples.com${route}</loc>`).length - 1,1);
  assert.ok(!/\$\s*\d|\bPPF\b/.test(project.summary));
});
