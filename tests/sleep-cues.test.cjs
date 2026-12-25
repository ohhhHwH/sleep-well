const test=require('node:test');
const assert=require('node:assert/strict');
const {analyze}=require('../app/src/main/assets/ui/sleep.js');
const MIN=60000;
function sample(mode='night') {
    const start=+new Date(2026,4,17,23,50);
    const levels=Array.from({length:30},(_,i)=>({
        start:start+i*MIN,end:start+(i+1)*MIN,
        avgDb:-50,peakDb:-26,validMs:MIN,breathMs:i%2?0:3000
    }));
    const n={mode,start,end:start+30*MIN,validMs:30*MIN,ml:true,shared:false,gaps:[],levels,events:[]};
    n.sound=(type,min,source='',len=1200)=>n.events.push({
        type,start:start+min*MIN,end:start+min*MIN+len,source,score:.8
    });
    return n;
}
const keys=n=>analyze(n).slots.map(s=>s.key);
test('quiet on its own is insufficient, with or without motion in a different window',()=>{
    const n=sample();n.levels.forEach(x=>x.breathMs=0);
    assert.deepEqual([...new Set(keys(n))],['unknown']);
    n.sound('rustle',1);
    assert.equal(keys(n)[0],'light');
    assert(!keys(n).includes('deep'));
});
test('breathing without movement context, environmental noise and cough do not imply a turn',()=>{
    const n=sample();
    n.sound('noise',2);n.sound('cough',3);n.sound('grind',9);
    assert.equal(analyze(n).movement,0);
    assert(!keys(n).some(k=>['deep','light'].includes(k)));
});
test('few movements, sustained stillness with breathing, repeated movement, and user corrections',()=>{
    const n=sample();
    for(const t of [0.5,26,27,29])n.sound('rustle',t);
    assert.deepEqual(keys(n),['light','deep','deep','deep','deep','active']);
    n.events[0].source='wrong';
    n.events[1].source='other';n.events[2].source='unknown';
    assert.equal(analyze(n).movement,1);
    assert.equal(keys(n).at(-1),'light');
    assert(!keys(n).includes('deep'));
});
test('same record does not claim personal stages for co-occupancy, degraded model or old data',()=>{
    const n=sample();n.sound('rustle',1);
    for(const patch of [{shared:true},{ml:false},{levels:undefined},{validMs:3000}])
        assert(analyze({...n,...patch}).reason);
});
test('midnight self-report and dropout break stillness',()=>{
    const n=sample();n.sound('rustle',1);n.awake='00:01';
    n.gaps.push({start:n.start+16*MIN,end:n.start+19*MIN});
    assert.equal(keys(n)[2],'wake');
    assert.equal(keys(n)[3],'gap');
    assert(!keys(n).includes('deep'));
});
test('nap uses two minute bins, short or obscured periods remain unclassified',()=>{
    const n=sample('nap');n.sound('rustle',1);
    n.sound('noise',3,'',30000);
    n.levels[6].avgDb=-95;
    const slots=analyze(n).slots;
    assert.equal(slots.length,15);
    assert.equal(slots[1].key,'unknown');
    assert.equal(slots[3].key,'gap');
    assert(!keys(n).includes('deep'));
    n.sound('rustle',9);
    assert(keys(n).includes('deep'));
});
test('a long dropout resets the context even when breathing recurs',()=>{
    const n=sample('nap');n.sound('rustle',1);
    n.gaps=[{start:n.start+10*MIN,end:n.start+12*MIN}];
    assert.equal(keys(n)[4],'deep');
    assert.equal(keys(n)[5],'gap');
    assert(keys(n).slice(6).every(k=>k==='unknown'));
});
