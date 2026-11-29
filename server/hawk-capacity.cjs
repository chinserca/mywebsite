'use strict';
const LIMIT = 15;
// Calendar arithmetic uses Toronto's date, so the reset follows local midnight and DST.
function weekKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const value = type => Number(parts.find(p => p.type === type).value);
  const day = new Date(Date.UTC(value('year'),value('month')-1,value('day')));
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay()+6)%7);
  return day.toISOString().slice(0,10);
}
function availability(week, orders = []) {
  const used = orders.reduce((sum,order) => sum + order.items.reduce((n,item) => n+item.quantity,0),0);
  return {week,limit:LIMIT,used,remaining:Math.max(0,LIMIT-used),timeZone:'America/Toronto'};
}
module.exports = { LIMIT,weekKey,availability };
