// Dinheiro (sempre em centavos inteiros) e datas ("AAAA-MM-DD", no horário do aparelho).

export function lerReais(texto) {
  const t = String(texto).trim().replace(/^R\$\s*/i, "");
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) return centavos(t.replaceAll(".", "").replace(",", "."));
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return centavos(t.replace(",", "."));
  return null;
}

function centavos(numero) {
  const [inteiro, fracao = ""] = numero.split(".");
  return Number(inteiro) * 100 + Number(fracao.padEnd(2, "0"));
}

export function reais(valor) {
  const abs = Math.abs(valor);
  const inteiro = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  return `${valor < 0 ? "-" : ""}R$ ${inteiro},${String(abs % 100).padStart(2, "0")}`;
}

const dois = (n) => String(n).padStart(2, "0");

export function hoje(agora = new Date()) {
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}
