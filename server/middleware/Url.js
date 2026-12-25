function getBaseUrl(path = "") {
  const baseUrl = process.env.BASE_URL ||
    'https://www.dhandigigold.com';

  return `${baseUrl.replace(/\/+$/, "")}/${String(path).replace(/^\/+/, "")}`;
}


module.exports = {
  getBaseUrl
};