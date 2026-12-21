export function noticesFromLog(lines) {
  const out = [];
  for (const line of lines) {
    let m = line.match(/^(.+) passed GO and collected \$(\d+)\.$/);
    if (m) { out.push(`+$${m[2]} Passed GO`); continue; }
    m = line.match(/^(.+) landed on GO and collected \$(\d+)\.$/);
    if (m) { out.push(`Landed on GO`); out.push(`+$${m[2]} Landed on GO`); continue; }
    m = line.match(/^(.+) paid (.+) \$(\d+) rent for (.+)\.$/);
    if (m) {
      out.push(`Paid $${m[3]} rent to ${m[2]} for ${m[4]}`);
      out.push(`${m[2]} collected $${m[3]} rent`);
      continue;
    }
    m = line.match(/^(.+) paid \$(\d+) (Income Tax|Luxury Tax) to the Bank\.$/);
    if (m) { out.push(`${m[1]} paid $${m[2]} ${m[3]}`); continue; }
    m = line.match(/^(.+) collected \$(\d+)\.$/);
    if (m) { out.push(`${m[1]} collected $${m[2]}`); continue; }
    m = line.match(/^(.+) paid \$(\d+) to the Bank\.$/);
    if (m) { out.push(`${m[1]} paid $${m[2]} to the Bank`); continue; }
    m = line.match(/^(.+) paid \$(\d+) to each other player\.$/);
    if (m) { out.push(`${m[1]} paid $${m[2]} to each other player`); continue; }
    m = line.match(/^(.+) bought (.+) for \$(\d+)\.$/);
    if (m) { out.push(`${m[1]} bought ${m[2]} for $${m[3]}`); continue; }
    m = line.match(/^(.+) paid \$(\d+) and is out of Jail/);
    if (m) { out.push(`${m[1]} paid $${m[2]} jail fine`); continue; }
    m = line.match(/^(.+) did not roll doubles on the third try, paid \$(\d+)/);
    if (m) { out.push(`${m[1]} paid $${m[2]} jail fine`); continue; }
    m = line.match(/^(.+) landed on Free Parking and collected the \$(\d+) pot\.$/);
    if (m) { out.push(`${m[1]} collected $${m[2]} Free Parking pot`); continue; }
    m = line.match(/^(.+) won (.+) for \$(\d+)\.$/);
    if (m) { out.push(`${m[1]} bought ${m[2]} for $${m[3]}`); continue; }
  }
  return out;
}

export function rentAmountFromNotices(notices) {
  for (const line of notices) {
    const paid = line.match(/^Paid \$(\d+) rent to /);
    if (paid) return Number(paid[1]);
    const collected = line.match(/ collected \$(\d+) rent$/);
    if (collected) return Number(collected[1]);
  }
  return null;
}

export function rentAmountFromLog(lines) {
  for (const line of lines) {
    const m = line.match(/ paid .+ \$(\d+) rent for .+\.$/);
    if (m) return Number(m[1]);
  }
  return null;
}
