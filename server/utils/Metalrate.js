// ── Fetch live gold/silver rates from ICS ────────────────────────────────────

async function fetchCurrentRates() {
  const url = 'https://dhanbill.dhandigigold.com/api?url=list-rate-entries'

  let response = await fetch(url, {
    method:   'POST',
    headers:  { 'Content-Type': 'application/json', Accept: 'application/json' },
    body:     JSON.stringify({}),
    redirect: 'manual',
  })

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')
    if (!location) throw new Error('Rate API redirected without a location')
    response = await fetch(new URL(location, url).toString(), {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body:    JSON.stringify({}),
    })
  }

  const json = await response.json()
  const rate = json?.data?.[0]
  if (!rate) throw new Error('Gold rate not available')

  return {
    boardRateGold:   rate.boardRateGold,
    boardRateSilver: rate.boardRateSilver,
    cashRateGold:    rate.cashRateGold,
    cashRateSilver:  rate.cashRateSilver,
    rtgsRateGold:    rate.rtgsRateGold,
    rtgsRateSilver:  rate.rtgsRateSilver,
  }
}

function getRateForPaymentType(rates, metalType, paymentType) {
  if (metalType === 'gold') {
    if (paymentType === 'Cash') return rates.cashRateGold
    if (paymentType === 'Rtgs') return rates.rtgsRateGold
    return rates.boardRateGold
  } else {
    if (paymentType === 'Cash') return rates.cashRateSilver
    if (paymentType === 'Rtgs') return rates.rtgsRateSilver
    return rates.boardRateSilver
  }
}

module.exports = { fetchCurrentRates, getRateForPaymentType }