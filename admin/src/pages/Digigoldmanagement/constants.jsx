export const RATES = { gold: 7542, silver: 94.20 };

export const PLANS = {
  gold: {
    standard: [
      { id: 1, name: 'Gold Starter', range: '₹500 – ₹5,000', quick: [500, 1000, 2000, 5000] },
      { id: 2, name: 'Gold Classic', range: '₹5,001 – ₹25,000', quick: [5000, 10000, 25000] },
      { id: 3, name: 'Gold Premium', range: '₹25,001 – ₹1,00,000', quick: [25000, 50000, 100000] },
    ],
    sip: [
      { id: 4, name: 'Gold SIP Basic', range: '₹500 / month', quick: [500, 1000, 2000] },
      { id: 5, name: 'Gold SIP Plus', range: '₹1,000 / month', quick: [1000, 2000, 5000] },
      { id: 6, name: 'Gold SIP Elite', range: '₹5,000 / month', quick: [5000, 10000, 25000] },
    ],
  },
  silver: {
    standard: [
      { id: 7, name: 'Silver Starter', range: '₹500 – ₹5,000', quick: [500, 1000, 2000, 5000] },
      { id: 8, name: 'Silver Classic', range: '₹5,001 – ₹25,000', quick: [5000, 10000, 25000] },
    ],
    sip: [
      { id: 9, name: 'Silver SIP Basic', range: '₹500 / month', quick: [500, 1000, 2000] },
      { id: 10, name: 'Silver SIP Plus', range: '₹2,000 / month', quick: [2000, 5000, 10000] },
    ],
  },
};