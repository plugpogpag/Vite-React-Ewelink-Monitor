/**
 * มิเตอร์ที่ขอประวัติรายชั่วโมง (getHoursKwh) จากคลาวด์ได้ — ตระกูล POW
 * ปลั๊กอย่าง S61 มีแค่ dayKwh/monthKwh และจะ timeout ถ้าขอรายชั่วโมง
 */
export function supportsHourlyKwh(device: {
  productModel?: string;
  params?: Record<string, unknown>;
}): boolean {
  if ((device.productModel ?? '').toUpperCase().includes('POW')) return true;
  const params = device.params ?? {};
  return 'getHoursKwh' in params || 'hoursKwhData' in params;
}
