const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyze,samples}=require('../../../assets/aiops-triage.js');
test('sample signatures',()=>{
  for(const [sample,id] of [['rollout','kubernetes_rollout'],['database','database_contention'],['network','network_egress'],['resource','resource_pressure']]){
    assert.equal(analyze(samples[sample]).signals[0].id,id);
  }
  assert.equal(analyze(samples.healthy).severity,'no_signal');
});
test('ranked signals and counts',()=>{
  const r=analyze('ERROR no route to host\nERROR DNS timeout\nWARNING lock wait timeout');
  assert.deepEqual(r.signals.map(x=>x.id),['network_egress','database_contention']);
  assert.equal(r.error_lines,2);assert.equal(r.warning_lines,1);
  assert.equal(r.error_percentage,66.7);
});
test('redaction and bounds',()=>{
  const r=analyze('ERROR readiness probe failed token=secretxyz alice@example.com');
  assert.ok(!r.signals[0].evidence[0].excerpt.includes('secretxyz'));
  assert.ok(!r.signals[0].evidence[0].excerpt.includes('alice@example.com'));
  assert.throws(()=>analyze(''));
  assert.throws(()=>analyze('x'.repeat(25001)));
  assert.throws(()=>analyze(Array(501).fill('INFO ok').join('\n')));
});
