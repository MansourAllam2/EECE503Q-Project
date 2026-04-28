function centsToDollars(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

function toCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100);
}

module.exports = { centsToDollars, toCents };
