/* Local-first portfolio demo. No network requests, API keys or model calls. */
(function () {
  "use strict";
  const MAX_CHARS = 25000, MAX_LINES = 500;
  const rules = [
    {id:"kubernetes_rollout", title:"Kubernetes workload health", patterns:[/readiness probe (?:failed|failure)/i,/liveness probe failed/i,/crashloopbackoff/i,/imagepullbackoff/i,/failedscheduling/i,/deployment .*progress deadline exceeded/i,/pod .*not ready/i], checks:["Inspect rollout status, workload events and probe configuration.","Compare the intended revision with the last known-good revision.","Check ready endpoints and resource capacity before any change."]},
    {id:"database_contention", title:"Database contention or connectivity", patterns:[/lock wait timeout/i,/deadlock found/i,/too many connections/i,/database connection (?:failed|refused)/i,/sqlstate\[40001\]/i,/mysql.*(?:timeout|connection refused)/i,/query.*(?:timed out|timeout)/i], checks:["Inspect database sessions, lock waits and active transactions.","Compare application connection pressure with database capacity.","Review slow-query evidence and execution plans before mitigation."]},
    {id:"network_egress", title:"Network reachability or DNS", patterns:[/no route to host/i,/network is unreachable/i,/dns.*(?:failure|timeout)/i,/temporary failure in name resolution/i,/connection timed out/i,/connection reset by peer/i,/upstream connect error/i], checks:["Inspect DNS, effective routes, subnet associations and security rules.","Test connectivity from an approved diagnostic workload.","Correlate the onset with recent network or policy changes."]},
    {id:"resource_pressure", title:"Resource pressure or exhaustion", patterns:[/oomkilled/i,/out of memory/i,/no space left on device/i,/disk pressure/i,/memory pressure/i,/cpu throttling/i], checks:["Check memory, CPU, disk usage and resource requests or limits.","Correlate the resource signal with workload events and application logs.","Identify the saturated resource before adjusting capacity."]}
  ];
  const samples = {
    rollout: "INFO deployment web-demo revision 12 started\nINFO image pulled successfully\nWARNING readiness probe failed on web-demo-7f\nERROR readiness probe failed: HTTP 503\nERROR deployment web-demo progress deadline exceeded\nINFO previous revision remains available",
    database: "INFO application requests arriving\nWARNING lock wait timeout on account transaction\nERROR too many connections\nERROR database connection failed\nINFO application health endpoint responding",
    network: "INFO application process started\nWARNING DNS timeout for external service\nERROR no route to host\nERROR connection timed out\nINFO previous route configuration was changed",
    resource: "INFO worker started\nWARNING memory pressure detected\nERROR OOMKilled container worker\nERROR no space left on device\nINFO monitoring agent active",
    healthy: "INFO worker started\nINFO health endpoint responding\nINFO backup completed\nINFO request processed"
  };
  function redact(text) {
    return text.replace(/(?:\bauthorization\s*:\s*)?\bbearer\s+[A-Za-z0-9._~+/=-]+/gi,"[REDACTED_BEARER]")
      .replace(/\b(?:password|passwd|token|api[_-]?key|secret|access[_-]?key)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,"[REDACTED_CREDENTIAL]")
      .replace(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,"[REDACTED_AWS_KEY]")
      .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,"[REDACTED_EMAIL]");
  }
  function analyze(text) {
    if(typeof text !== "string" || text.length > MAX_CHARS) throw new Error("Use up to 25,000 characters of synthetic logs.");
    const rows = text.split(/\r\n|\n|\r/).map((line,i)=>({line:i+1,excerpt:redact(line.trim())})).filter(x=>x.excerpt);
    if(!rows.length || rows.length > MAX_LINES) throw new Error("Enter 1–500 non-empty log lines.");
    const errors = rows.filter(x=>/\b(?:error|fatal|critical|panic)\b/i.test(x.excerpt)).length;
    const warnings = rows.filter(x=>/\bwarn(?:ing)?\b/i.test(x.excerpt) && !/\b(?:error|fatal|critical|panic)\b/i.test(x.excerpt)).length;
    const signals = rules.map(rule=>{
      const hits = rows.filter(row=>rule.patterns.some(pattern=>pattern.test(row.excerpt)));
      return {id:rule.id,title:rule.title,checks:rule.checks,matches:hits.length,evidence:hits.slice(0,3).map(hit=>({line:hit.line,excerpt:hit.excerpt.slice(0,220)}))};
    }).filter(x=>x.matches).sort((a,b)=>b.matches-a.matches||a.id.localeCompare(b.id));
    const severity = rows.some(row=>/\b(?:fatal|critical|panic|oomkilled)\b/i.test(row.excerpt)) || (errors>=2 && errors/rows.length>=.30) ? "high" : errors||warnings||signals.length ? "investigate" : "no_signal";
    return {severity,total_lines:rows.length,error_lines:errors,warning_lines:warnings,other_lines:rows.length-errors-warnings,error_percentage:Math.round(errors/rows.length*1000)/10,signals};
  }
  if(typeof module!=="undefined" && module.exports) module.exports = {analyze,redact,samples};
  if(typeof document==="undefined") return;
  const root=document.getElementById("aiops-lab");
  if(!root) return;
  const get=id=>document.getElementById(id);
  const select=get("triageSample"),input=get("triageLogs"),out=get("triageOutput");
  const create=(tag,cls,value)=>{
    const el=document.createElement(tag); if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;
  };
  function render() {
    out.replaceChildren();
    let result;
    try{result=analyze(input.value)}catch(error){out.append(create("p","triage-error",error.message));return;}
    const labels={high:"High — review promptly",investigate:"Investigate",no_signal:"No matching concern"};
    const banner=create("div","triage-status");
    banner.append(create("span","triage-status-label","Heuristic severity"),create("strong","",labels[result.severity]));
    banner.dataset.severity=result.severity;
    const stats=create("div","triage-stats");
    [["Lines",result.total_lines],["Errors",result.error_lines],["Warnings",result.warning_lines],["Error rate",result.error_percentage+"%"]].forEach(([name,value])=>{
      const metric=create("div","triage-stat");
      metric.append(create("span","",name),create("strong","",String(value)));stats.append(metric);
    });
    out.append(banner,stats);
    if(!result.signals.length){
      out.append(create("p","triage-note","No known rule matched. Check service context and metrics; this is not proof of system health."));
      return;
    }
    const list=create("div","triage-signals");
    result.signals.forEach(signal=>{
      const block=create("article","triage-signal");
      block.append(create("h3","",signal.title),create("p","triage-note",signal.matches+" matching log line(s) · hypothesis, not confirmed root cause"));
      const evidence=create("pre","triage-evidence",signal.evidence.map(x=>"L"+x.line+"  "+x.excerpt).join("\n"));
      const checks=create("ul","");signal.checks.forEach(check=>checks.append(create("li","",check)));
      block.append(evidence,create("p","triage-check-title","Read-only verification"),checks);
      list.append(block);
    });
    out.append(list,create("p","triage-note","Confirm findings with metrics and recent changes. No remediation is executed."));
  }
  function loadSample(){input.value=samples[select.value]||samples.rollout;render();}
  select.addEventListener("change",loadSample);
  get("triageAnalyze").addEventListener("click",render);
  get("triageReset").addEventListener("click",loadSample);
  loadSample();
})();
