import type {
  DeliveryType,
  SlaughterAlgorithmConfig,
} from "@/types/mandira";

export const DEFAULT_SLAUGHTER_ALGORITHM: SlaughterAlgorithmConfig = {
  slaughter_start_time: "06:30",
  initial_batch_end_time: "07:00",
  initial_batch_count: 10,
  batch_size: 7,
  batch_duration_min: 20,
};

export const DELIVERY_TYPE_LABELS: Record<DeliveryType, string> = {
  kesim_ve_sokum: "Kesim ve Söküm Dahil",
  sadece_kesim: "Sadece Kesim (Sökümsüz)",
  canli_teslim: "Canlı Teslim (Kesimsiz)",
};

export const DELIVERY_TYPE_SHORT: Record<DeliveryType, string> = {
  kesim_ve_sokum: "Kesim + Söküm",
  sadece_kesim: "Sadece Kesim",
  canli_teslim: "Canlı Teslim",
};

export const DELIVERY_TYPE_DESCRIPTIONS: Record<DeliveryType, string> = {
  kesim_ve_sokum:
    "Çiftlikte kesilir ve söküm/parçalama işlemi dahil teslim edilir.",
  sadece_kesim:
    "Çiftlikte yalnızca kesim yapılır; söküm yapılmadan teslim edilir.",
  canli_teslim:
    "Kesim sırasına girmez; hayvan canlı olarak teslim alınır.",
};

function parseTimeToMinutes(hhmm: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? "").trim());
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/**
 * Sıra numarasına göre tahmini kesim zamanı hesaplar.
 * - Canlı teslim: kesim sırasına girmez.
 * - İlk N mal (varsayılan 10): "Namazdan Hemen Sonra (06:30 - 07:00)".
 * - 11. mal ve sonrası: 8 kancada aynı anda kesim -> her 15-20 dk'da ortalama 6-8 mal
 *   (varsayılan 7 mal / 20 dk). Sadece kesim ile kesim+söküm aynı kesim süresini paylaşır.
 */
export function calculateEstimatedSlaughterTime(params: {
  orderNo: number | null | undefined;
  deliveryType: DeliveryType;
  settings?: Partial<SlaughterAlgorithmConfig> | null;
  customOverride?: string | null;
}): string {
  if (params.deliveryType === "canli_teslim") {
    return "Canlı Teslim (Kesimsiz)";
  }

  if (params.customOverride && params.customOverride.trim()) {
    return params.customOverride.trim();
  }

  const orderNo = Number(params.orderNo);
  if (!Number.isFinite(orderNo) || orderNo <= 0) {
    return "Sıra Numarası Bekleniyor";
  }

  const startStr =
    params.settings?.slaughter_start_time ||
    DEFAULT_SLAUGHTER_ALGORITHM.slaughter_start_time;
  const initialEndStr =
    params.settings?.initial_batch_end_time ||
    DEFAULT_SLAUGHTER_ALGORITHM.initial_batch_end_time;
  const initialCount = Math.max(
    1,
    Math.round(
      Number(params.settings?.initial_batch_count) ||
        DEFAULT_SLAUGHTER_ALGORITHM.initial_batch_count
    )
  );
  const batchSize = Math.max(
    1,
    Math.round(
      Number(params.settings?.batch_size) ||
        DEFAULT_SLAUGHTER_ALGORITHM.batch_size
    )
  );
  const batchDuration = Math.max(
    5,
    Math.round(
      Number(params.settings?.batch_duration_min) ||
        DEFAULT_SLAUGHTER_ALGORITHM.batch_duration_min
    )
  );

  if (orderNo <= initialCount) {
    return `Namazdan Hemen Sonra (${startStr} - ${initialEndStr})`;
  }

  const baseMinutes = parseTimeToMinutes(initialEndStr, 420); // 07:00
  const afterInitialZeroBased = orderNo - initialCount - 1;
  const batchIndex = Math.floor(afterInitialZeroBased / batchSize);

  const windowStart = baseMinutes + batchIndex * batchDuration;
  const windowEnd = windowStart + batchDuration;

  return `${formatMinutesToHHMM(windowStart)} - ${formatMinutesToHHMM(windowEnd)}`;
}

export interface SchedulePreviewBand {
  rangeLabel: string;
  timeWindow: string;
  note: string;
}

export function buildSchedulePreviewBands(
  settings?: Partial<SlaughterAlgorithmConfig> | null,
  extraBatches = 5
): SchedulePreviewBand[] {
  const initialCount = Math.max(
    1,
    Math.round(
      Number(settings?.initial_batch_count) ||
        DEFAULT_SLAUGHTER_ALGORITHM.initial_batch_count
    )
  );
  const batchSize = Math.max(
    1,
    Math.round(
      Number(settings?.batch_size) || DEFAULT_SLAUGHTER_ALGORITHM.batch_size
    )
  );

  const bands: SchedulePreviewBand[] = [
    {
      rangeLabel: `Sıra #1 - #${initialCount}`,
      timeWindow: calculateEstimatedSlaughterTime({
        orderNo: 1,
        deliveryType: "kesim_ve_sokum",
        settings,
      }),
      note: "Açılış grubu (ilk kesim dalgası)",
    },
  ];

  for (let i = 0; i < extraBatches; i++) {
    const startOrder = initialCount + 1 + i * batchSize;
    const endOrder = startOrder + batchSize - 1;
    bands.push({
      rangeLabel: `Sıra #${startOrder} - #${endOrder}`,
      timeWindow: calculateEstimatedSlaughterTime({
        orderNo: startOrder,
        deliveryType: "kesim_ve_sokum",
        settings,
      }),
      note: `${batchSize} kurbanlık paralel kesim grubu`,
    });
  }

  return bands;
}
