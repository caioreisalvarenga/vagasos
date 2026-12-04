function emv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function generatePixPayload(params: {
  key: string;
  name: string;
  city: string;
  amount?: number;
  description?: string;
  txid?: string;
}): string {
  const name = params.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().slice(0, 25);
  const city = params.city.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().slice(0, 15);
  const key = params.key.trim().slice(0, 77);
  const desc = params.description?.trim().slice(0, 50);

  const mai = [
    emv("00", "br.gov.bcb.pix"),
    emv("01", key),
    ...(desc ? [emv("02", desc)] : [])
  ].join("");

  const amountStr = params.amount && params.amount > 0 ? params.amount.toFixed(2) : "";

  const parts = [
    emv("00", "01"),
    emv("26", mai),
    emv("52", "0000"),
    emv("53", "986"),
    ...(amountStr ? [emv("54", amountStr)] : []),
    emv("58", "BR"),
    emv("59", name || "VAGAOS"),
    emv("60", city || "BRASIL"),
    emv("62", emv("05", (params.txid || "***").slice(0, 25))),
  ];

  const withoutCrc = parts.join("") + "6304";
  return withoutCrc + crc16(withoutCrc);
}
