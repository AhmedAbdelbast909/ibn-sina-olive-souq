export type DestinationCountry = "EG" | "SA" | "AE" | "KW" | "QA" | "BH" | "OM";

export type Governorate = {
  nameAr: string;
  nameEn: string;
  country: DestinationCountry;
  countryName: string;
  currency: string;
  imileCountry: string;
  bostaCityCode: string;
  bostaCityId: string;
  zone: "cairo" | "alex" | "delta" | "canal" | "upper" | "remote" | "gulf";
  dropOffAvailable: boolean;
};

function egypt(
  nameAr: string,
  nameEn: string,
  bostaCityCode: string,
  bostaCityId: string,
  zone: Governorate["zone"],
  dropOffAvailable = true,
): Governorate {
  return {
    nameAr,
    nameEn,
    country: "EG",
    countryName: "Egypt",
    currency: "EGP",
    imileCountry: "EGY",
    bostaCityCode,
    bostaCityId,
    zone,
    dropOffAvailable,
  };
}

function gulf(
  nameAr: string,
  nameEn: string,
  country: DestinationCountry,
  countryName: string,
  currency: string,
  imileCountry: string,
): Governorate {
  return {
    nameAr,
    nameEn,
    country,
    countryName,
    currency,
    imileCountry,
    bostaCityCode: "",
    bostaCityId: "",
    zone: "gulf",
    dropOffAvailable: false,
  };
}

export const GOVERNORATES: Governorate[] = [
  egypt("القاهرة", "Cairo", "EG-01", "FceDyHXwpSYYF9zGW", "cairo"),
  egypt("الجيزة", "Giza", "EG-25", "0064Qb0OgcA", "cairo"),
  egypt("القليوبية", "El Kalioubia", "EG-06", "yp3atroeTwnyiBNKE", "cairo"),
  egypt("الإسكندرية", "Alexandria", "EG-02", "Jrb6X6ucjiYgMP4T7", "alex"),
  egypt("البحيرة", "Behira", "EG-04", "g3GchTSmCgR2JynsJ", "delta"),
  egypt("الدقهلية", "Dakahlia", "EG-05", "RrDhS8YYsXAwZ9Zfo", "delta"),
  egypt("الغربية", "Gharbia", "EG-07", "K3RwC677J8kJytdZD", "delta"),
  egypt("كفر الشيخ", "Kafr Alsheikh", "EG-08", "ByP7rFCjL6XzF6j4S", "delta"),
  egypt("المنوفية", "Monufia", "EG-09", "ruBSjGBDX9wpRa3cc", "delta"),
  egypt("الشرقية", "Sharqia", "EG-10", "6ExcoGbpYHnggP8JD", "delta"),
  egypt("دمياط", "Damietta", "EG-14", "qoZvYcZ8Cqji4pGp5", "delta"),
  egypt("الإسماعيلية", "Ismailia", "EG-11", "PJqNriLtFtx2cfkKP", "canal"),
  egypt("السويس", "Suez", "EG-12", "PickurJ5uJZ9rDTHW", "canal"),
  egypt("بورسعيد", "Port Said", "EG-13", "skFtf6ZmKo8kBEBDK", "canal"),
  egypt("الفيوم", "Fayoum", "EG-15", "BW5MiNxEirB7tuz2y", "upper"),
  egypt("بني سويف", "Bani Suif", "EG-16", "LzbbvTzZ7D2CgE2PL", "upper"),
  egypt("المنيا", "Menya", "EG-19", "si6eLnKjXqTFTMBj9", "upper"),
  egypt("أسيوط", "Assuit", "EG-17", "7mDPAohM3ArSZmWTm", "upper"),
  egypt("سوهاج", "Sohag", "EG-18", "n3EENg2adhuR9xBZK", "upper"),
  egypt("قنا", "Qena", "EG-20", "vfTHTes3uGjAszgtg", "upper"),
  egypt("أسوان", "Aswan", "EG-21", "kLvZ5JY6LJPL5chzN", "upper"),
  egypt("الأقصر", "Luxor", "EG-22", "wgYEdH2WMzxGE2Ztp", "upper"),
  egypt("البحر الأحمر", "Red Sea", "EG-23", "r5TscLCNSjR2GimxQ", "remote"),
  egypt("مطروح", "Matrouh", "EG-28", "KBpGiRZJMIx", "remote"),
  egypt("شمال سيناء", "North Sinai", "EG-27", "ZuCaDAVQlPT", "remote", false),
  egypt("جنوب سيناء", "South Sinai", "EG-26", "nG_c44vHQht", "remote"),
  egypt("الوادي الجديد", "New Valley", "EG-24", "w4yDVHVJWqa4HpbzA", "remote"),
  gulf("الرياض", "Riyadh", "SA", "Saudi Arabia", "SAR", "KSA"),
  gulf("جدة", "Jeddah", "SA", "Saudi Arabia", "SAR", "KSA"),
  gulf("الدمام", "Dammam", "SA", "Saudi Arabia", "SAR", "KSA"),
  gulf("مكة", "Makkah", "SA", "Saudi Arabia", "SAR", "KSA"),
  gulf("المدينة", "Madinah", "SA", "Saudi Arabia", "SAR", "KSA"),
  gulf("دبي", "Dubai", "AE", "United Arab Emirates", "AED", "UAE"),
  gulf("أبوظبي", "Abu Dhabi", "AE", "United Arab Emirates", "AED", "UAE"),
  gulf("الشارقة", "Sharjah", "AE", "United Arab Emirates", "AED", "UAE"),
  gulf("الكويت", "Kuwait", "KW", "Kuwait", "KWD", "KWT"),
  gulf("الدوحة", "Doha", "QA", "Qatar", "QAR", "QAT"),
  gulf("المنامة", "Manama", "BH", "Bahrain", "BHD", "BHR"),
  gulf("مسقط", "Muscat", "OM", "Oman", "OMR", "OMN"),
];

const ZONE_FEES_CENTS: Record<Governorate["zone"], number> = {
  cairo: 5000,
  alex: 6000,
  delta: 7000,
  canal: 7500,
  upper: 8500,
  remote: 10000,
  gulf: 15000,
};

export function findGovernorate(name: string): Governorate | undefined {
  const needle = name.trim();
  return GOVERNORATES.find(
    (item) => item.nameAr === needle || item.nameEn.toLowerCase() === needle.toLowerCase(),
  );
}

export function defaultFeeForGovernorate(name: string, fallbackCents: number): number {
  const governorate = findGovernorate(name);
  if (!governorate) return fallbackCents;
  return ZONE_FEES_CENTS[governorate.zone];
}
