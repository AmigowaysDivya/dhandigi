// utils/interestConfig.js

function checkInterval(interval, now) {
  if (interval === "daily")   return true;
  if (interval === "weekly")  return now.getDay() === 1;
  if (interval === "monthly") return now.getDate() === 1;
  return false;
}

function getPeriodRate(totalPercent, fromDate, toDate, interval) {
  if (!fromDate || !toDate) return totalPercent;
  const diffDays = (new Date(toDate) - new Date(fromDate)) / (1000 * 60 * 60 * 24);
  let periods = 1;
  if (interval === "daily")   periods = Math.max(1, Math.round(diffDays));
  if (interval === "weekly")  periods = Math.max(1, Math.round(diffDays / 7));
  if (interval === "monthly") periods = Math.max(1, Math.round(diffDays / 30));
  return totalPercent / periods;
}

function getPeriodStart(interval, now) {
  const d = new Date(now);
  if (interval === "daily")   d.setDate(d.getDate() - 1);
  if (interval === "weekly")  d.setDate(d.getDate() - 7);
  if (interval === "monthly") d.setMonth(d.getMonth() - 1);
  return d;
}

module.exports = { checkInterval, getPeriodRate, getPeriodStart };