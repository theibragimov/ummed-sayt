'use client';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ShoppingCart, Plus, Minus, Trash2, ChevronLeft, CheckCircle,
  Search, Package, X, ChevronDown, ChevronUp, Phone, User, Building2,
  Menu, ChevronRight, LayoutList, LayoutGrid, Trophy, Truck, BadgePercent, MapPin,
  Link2, Check, History as HistoryIcon,
} from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Product {
  id: string;
  type: string;
  name: string;
  code: string;
  article?: string;
  categoryId: string | null;
  categoryName: string;
  rootCategoryId: string | null;
  rootCategoryName: string;
  price: number;
  stock: number;
  imageHref: string;
  parentProductId?: string;
  discount?: boolean;
  discountPercent?: number;
  oldPrice?: number;
  promoUntil?: string;
  variantLabel?: string;
}

// MoySklad miniatyuralari ochiq CDN'da (token kerak emas) — brauzer ularni to'g'ridan-to'g'ri
// yuklaydi. Vercel proksi orqali o'tish har bir rasmga ~1 soniya qo'shardi va rate-limitga tushardi.
const MINI_HOSTS = ['miniature-prod.moysklad.ru', 'tinyimage-prod.moysklad.ru'];
function miniImg(href: string): string {
  try {
    if (MINI_HOSTS.includes(new URL(href).hostname)) return href;
  } catch {}
  return `/api/order/image?href=${encodeURIComponent(href)}`;
}

// Oldindan yuklangan rasmlar (qayta yuklamaslik uchun)
const prefetchedImages = new Set<string>();

// Faqat "Makon Mirzo" kategoriyasidagi mahsulotlarda kod o'rniga artikul ko'rsatiladi
const isMakonMirzo = (p: Product) =>
  /makon|макон/i.test(`${p.rootCategoryName} ${p.categoryName}`);
const displayCode = (p: Product) => (isMakonMirzo(p) ? (p.article || '') : p.code);

interface Category {
  id: string;
  name: string;
  children: { id: string; name: string }[];
  descendantIds: string[];
}

interface PriceType {
  id: string;
  name: string;
}

interface CartItem {
  product: Product;
  quantity: number;
}

type View = 'landing' | 'catalog' | 'cart' | 'checkout' | 'success' | 'history';

interface HistoryOrder {
  name: string;
  date: string;
  total: number;
  items: { name: string; quantity: number; product?: Product }[];
  customer?: { name: string; company: string; phone: string; address: string };
}
type Lang = 'uz' | 'ru';
type OnboardingStep = 'category' | 'display' | 'language';

// ─── Translations ─────────────────────────────────────────────────────────────

const T = {
  uz: {
    storeName: "Online Buyurtma",
    catalog: "Katalog",
    cart: "Savat",
    checkout: "Rasmiylashtirish",
    search: "Mahsulot qidirish...",
    allCategories: "Barcha mahsulotlar",
    noProducts: "Mahsulot topilmadi",
    cartEmpty: "Savat bo'sh",
    cartEmptySub: "Katalogdan mahsulot qo'shing",
    backToCatalog: "Katalogga qaytish",
    total: "Jami",
    items: "ta",
    orderBtn: "Buyurtma berish",
    namePlaceholder: "Ism Familya *",
    companyPlaceholder: "Firma nomi (ixtiyoriy)",
    phonePlaceholder: "+998 XX XXX XX XX *",
    addressPlaceholder: "Yetkazib berish manzili (ixtiyoriy)",
    submitBtn: "Tasdiqlash va yuborish",
    orderSummary: "Buyurtma tarkibi",
    successTitle: "Buyurtma qabul qilindi!",
    successMsg: "Tez orada siz bilan bog'lanamiz",
    orderNumber: "Buyurtma raqami",
    newOrder: "Yangi buyurtma",
    nameRequired: "Ism Familya kiritish majburiy",
    phoneRequired: "Telefon raqam kiritish majburiy",
    phoneInvalid: "To'g'ri telefon raqam kiriting",
    sending: "Yuborilmoqda...",
    clearCart: "Tozalash",
    priceList: "Narx ro'yxati",
    loading: "Yuklanmoqda...",
    loadError: "Katalog yuklanmadi. Iltimos, qayta urinib ko'ring.",
    retry: "Qayta urinish",
    submitError: "Buyurtma yuborishda xatolik yuz berdi. Iltimos, qayta urinib ko'ring.",
    sum: "so'm",
    add: "Qo'shish",
    categories: "Kategoriyalar",
    close: "Yopish",
    showMore: "Yana ko'rsatish",
    top50Cat: "TOP 50 mahsulotlar",
    ummedCat: "Ummed mahsulotlari",
    freeDeliveryNeed: "Toshkent shahar ichida bepul yetkazib berish uchun yana",
    freeDeliveryNeedEnd: "qoldi",
    barFreeNeed: ["Bepul yetkazib berishgacha yana ", " so'm qoldi"],
    barFreeAlmost: ["Oz qoldi! Yana ", " so'm — yetkazib berish bepul"],
    barFreeDone: "Tabriklaymiz! Toshkent bo'ylab yetkazib berish bepul 🎉",
    freeDeliveryDone: "Tabriklaymiz! Toshkent shahar ichida yetkazib berish sizga bepul.",
    freeDeliveryConfirmTitle: "Haqiqatan ham rasmiylashtirmoqchimisiz?",
    freeDeliveryConfirmMsg: ["Buyurtma summasini ", "2 mln so'm", "dan oshirsangiz, Toshkent bo'ylab yetkazib berish bepul."],
    addMoreBtn: "Mahsulot qo'shish",
    continueAnywayBtn: "Baribir davom etish",
    newArrivalBadge: "Yangilik",
    discountBadge: "Chegirma",
    onboardingCategoryTitle: "Kategoriya tanlang",
    onboardingCategoryHint: "Kerakli mahsulotlarni tez topish uchun shu tugma orqali kategoriyalar ro'yxatini oching.",
    onboardingViewTitle: "Ko'rinishni almashtiring",
    onboardingViewHint: "Mahsulotlarni rasmli grid yoki ixcham ro'yxat ko'rinishida ko'rishingiz mumkin.",
    onboardingLangTitle: "Tilni almashtiring",
    onboardingLangHint: "Buyurtma sahifasini o'zbek yoki rus tilida ishlatish uchun shu tugmani bosing.",
    onboardingNext: "Keyingisi",
    onboardingGotIt: "Tushunarli",
    ratingTitle: "Buyurtma jarayonini baholang",
    ratingThanks: "Bahoingiz uchun rahmat!",
    ratingLabels: ["Juda yomon", "Yomon", "O'rtacha", "Yaxshi", "A'lo"],
    ratingCommentTitle: "Nima yaxshilansa bo'ladi?",
    ratingCommentPlaceholder: "Izohingizni yozing...",
    ratingCommentSend: "Yuborish",
    shareLinkTitle: "Havolani nusxalash",
    linkCopied: "Havola nusxalandi",
  },
  ru: {
    storeName: "Онлайн Заказ",
    catalog: "Каталог",
    cart: "Корзина",
    checkout: "Оформление",
    search: "Поиск товара...",
    allCategories: "Все товары",
    noProducts: "Товары не найдены",
    cartEmpty: "Корзина пуста",
    cartEmptySub: "Добавьте товары из каталога",
    backToCatalog: "Вернуться в каталог",
    total: "Итого",
    items: "шт.",
    orderBtn: "Оформить заказ",
    namePlaceholder: "Имя Фамилия *",
    companyPlaceholder: "Название компании (необязательно)",
    phonePlaceholder: "+998 XX XXX XX XX *",
    addressPlaceholder: "Адрес доставки (необязательно)",
    submitBtn: "Подтвердить и отправить",
    orderSummary: "Состав заказа",
    successTitle: "Заказ принят!",
    successMsg: "Мы свяжемся с вами в ближайшее время",
    orderNumber: "Номер заказа",
    newOrder: "Новый заказ",
    nameRequired: "Введите имя и фамилию",
    phoneRequired: "Введите номер телефона",
    phoneInvalid: "Введите корректный номер телефона",
    sending: "Отправляем...",
    clearCart: "Очистить",
    priceList: "Прайс-лист",
    loading: "Загрузка...",
    loadError: "Каталог не загрузился. Пожалуйста, попробуйте ещё раз.",
    retry: "Повторить",
    submitError: "Ошибка при отправке заказа. Пожалуйста, попробуйте ещё раз.",
    sum: "сум",
    add: "Добавить",
    categories: "Категории",
    close: "Закрыть",
    showMore: "Показать ещё",
    top50Cat: "ТОП 50 товаров",
    ummedCat: "Товары Ummed",
    freeDeliveryNeed: "До бесплатной доставки по Ташкенту осталось",
    freeDeliveryNeedEnd: "",
    barFreeNeed: ["До бесплатной доставки осталось ", " сум"],
    barFreeAlmost: ["Почти! Ещё ", " сум — и доставка бесплатно"],
    barFreeDone: "Поздравляем! Доставка по Ташкенту бесплатно 🎉",
    freeDeliveryDone: "Поздравляем! Доставка по Ташкенту для вас бесплатна.",
    freeDeliveryConfirmTitle: "Вы действительно хотите оформить заказ?",
    freeDeliveryConfirmMsg: ["Если сумма заказа превысит ", "2 млн сум", ", доставка по Ташкенту будет бесплатной."],
    addMoreBtn: "Добавить товары",
    continueAnywayBtn: "Продолжить в любом случае",
    newArrivalBadge: "Новинка",
    discountBadge: "Скидка",
    onboardingCategoryTitle: "Выберите категорию",
    onboardingCategoryHint: "Откройте список категорий, чтобы быстрее найти нужные товары.",
    onboardingViewTitle: "Смените вид",
    onboardingViewHint: "Товары можно смотреть плиткой с фото или компактным списком.",
    onboardingLangTitle: "Смените язык",
    onboardingLangHint: "Нажмите эту кнопку, чтобы переключить страницу заказа на узбекский или русский язык.",
    onboardingNext: "Далее",
    onboardingGotIt: "Понятно",
    ratingTitle: "Оцените процесс оформления заказа",
    ratingThanks: "Спасибо за вашу оценку!",
    ratingLabels: ["Очень плохо", "Плохо", "Нормально", "Хорошо", "Отлично"],
    ratingCommentTitle: "Что можно улучшить?",
    ratingCommentPlaceholder: "Напишите ваш комментарий...",
    ratingCommentSend: "Отправить",
    shareLinkTitle: "Скопировать ссылку",
    linkCopied: "Ссылка скопирована",
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function track(event: string, props?: Record<string, unknown>) {
  try {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', event, props);
    }
  } catch {}
}

function fmtPrice(val: number): string {
  const v = Math.round(val / 100);
  return v.toLocaleString('ru-RU');
}

const CART_STORAGE_KEY = 'moysklad-order-cart-v1';
const CATALOG_CACHE_PREFIX = 'moysklad-order-catalog-v2';
const INITIAL_PRODUCT_LIMIT = 160;
const PRODUCT_LIMIT_STEP = 160;
const TOP50_CAT_ID = '__top50__';
// Nomida yoki kategoriyasi nomida "Ummed" so'zi bor mahsulotlar uchun virtual kategoriya
const UMMED_CAT_ID = '__ummed__';
function isUmmedProduct(p: Product): boolean {
  return /ummed|уммед/i.test(`${p.name} ${p.categoryName} ${p.rootCategoryName}`);
}
// Narxlar *100 birlikda saqlanadi (fmtPrice / 100), shuning uchun 2 000 000 so'm = 200 000 000
const FREE_DELIVERY_THRESHOLD = 200_000_000;
const NEW_ARRIVAL_CATEGORY_MARKER = 'Новинки';

// Narx turi: mijoz kirishda tanlaydi — 100% to'lov yoki rasrochka.
// 'full' uchun bo'sh ID yuboriladi: server o'zi "Цена 100%" ni tanlaydi (avvalgi standart).
// 'retail' faqat /med-devices havolasida ishlatiladi (tanlash oynasida yo'q)
type PriceMode = 'full' | 'installment' | 'retail';
const PRICE_MODE_STORAGE_KEY = 'order-price-mode';
const INSTALLMENT_PRICE_TYPE_ID = '20c8d4fe-959b-11ee-0a80-083400070914'; // MoySklad: "Цена рассрочка"
const RETAIL_PRICE_TYPE_ID = 'a5390e7f-024e-11ef-0a80-0d770017ef60'; // MoySklad: "Цена Розничная"
function priceTypeIdFor(mode: PriceMode): string {
  if (mode === 'retail') return RETAIL_PRICE_TYPE_ID;
  return mode === 'installment' ? INSTALLMENT_PRICE_TYPE_ID : '';
}
function readPriceMode(): PriceMode | null {
  try {
    const v = localStorage.getItem(PRICE_MODE_STORAGE_KEY);
    return v === 'full' || v === 'installment' ? v : null;
  } catch {
    return null;
  }
}

// ── Qidiruv: lotin/kirill farqsiz va kichik xatolarga chidamli ──
// "Аспиратор" = "aspirator" = "asrator"; "Ходунок" = "xodunok" = "xadinok" = "hoduno"
const CYR_TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: 'o', қ: 'k', ғ: 'g', ҳ: 'h',
};

// Matnni "talaffuz" ko'rinishiga keltiradi: kirill → lotin, x/kh/h → h, o → a, e/y → i,
// takroriy harflar bittaga, belgilar bo'sh joyga.
function normalizeSearch(s: string): string {
  return s.toLowerCase()
    .replace(/['`ʻʼ‘’]/g, '')
    .replace(/[а-яёўқғҳ]/g, ch => CYR_TO_LAT[ch] ?? ch)
    .replace(/kh/g, 'h').replace(/x/g, 'h').replace(/ts/g, 's').replace(/ph/g, 'f').replace(/zh/g, 'j')
    .replace(/c(?!h)/g, 'k').replace(/q/g, 'k').replace(/w/g, 'v')
    .replace(/o/g, 'a').replace(/[ey]/g, 'i')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([a-z])\1+/g, '$1')
    .trim();
}

// So'z boshidan q ga mos kelish uchun eng kam tahrir soni (Levenshtein, prefiks bo'yicha)
function prefixEditDistance(q: string, w: string): number {
  let prev = Array.from({ length: w.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const cur = [i];
    for (let j = 1; j <= w.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return Math.min(...prev);
}

function allowedSearchErrors(len: number): number {
  return len < 4 ? 0 : len < 6 ? 1 : len < 10 ? 2 : 3;
}

// Mos kelmasa -1; aks holda ball (0 — aniq, kattaroq — taxminiy moslik)
function searchScore(rawQuery: string, normQueryWords: string[], p: Product): number {
  const raw = `${p.name} ${p.code} ${p.article || ''}`;
  if (raw.toLowerCase().includes(rawQuery)) return 0;
  const norm = normalizeSearch(raw);
  const words = norm.split(' ');
  let score = 1;
  for (const qw of normQueryWords) {
    if (norm.includes(qw)) continue;
    const limit = allowedSearchErrors(qw.length);
    let best = Infinity;
    for (const w of words) {
      best = Math.min(best, prefixEditDistance(qw, w));
      if (best === 0) break;
    }
    if (best > limit) return -1;
    score += best + 1;
  }
  return score;
}

function isNewArrivalProduct(p: Product): boolean {
  return p.categoryName.includes(NEW_ARRIVAL_CATEGORY_MARKER) || p.rootCategoryName.includes(NEW_ARRIVAL_CATEGORY_MARKER);
}

interface CatalogCache {
  products: Product[];
  categories: Category[];
  priceTypes: PriceType[];
  selectedPriceType: PriceType | null;
}

function catalogCacheKey(ptId: string) {
  return `${CATALOG_CACHE_PREFIX}:${ptId || 'default'}`;
}

function readCatalogCache(ptId: string): CatalogCache | null {
  try {
    const raw = window.localStorage.getItem(catalogCacheKey(ptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.categories)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCatalogCache(ptId: string, data: CatalogCache) {
  try {
    window.localStorage.setItem(catalogCacheKey(ptId), JSON.stringify(data));
  } catch {}
}

function parseStoredCart(): Record<string, CartItem> {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Array.isArray(parsed.items)) return {};

    return parsed.items.reduce((acc: Record<string, CartItem>, item: any) => {
      if (!item?.product?.id || !Number.isFinite(Number(item.quantity))) return acc;
      acc[item.product.id] = {
        product: item.product,
        quantity: Math.max(1, Math.floor(Number(item.quantity))),
      };
      return acc;
    }, {});
  } catch {
    return {};
  }
}

function storeCart(cart: Record<string, CartItem>) {
  const items = Object.values(cart);
  if (!items.length) {
    window.localStorage.removeItem(CART_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 1, items }));
}

const HISTORY_STORAGE_KEY = 'order-history-v1';
const HISTORY_LIMIT = 20;

function parseHistory(): HistoryOrder[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function reconcileCart(
  cart: Record<string, CartItem>,
  products: Product[]
): Record<string, CartItem> {
  const byId = new Map(products.map(p => [p.id, p]));
  let changed = false;
  const next: Record<string, CartItem> = {};

  for (const [id, item] of Object.entries(cart)) {
    const currentProduct = byId.get(id) || item.product;
    next[id] = { product: currentProduct, quantity: item.quantity };
    if (currentProduct !== item.product) changed = true;
  }

  return changed ? next : cart;
}

// ─── Image Lightbox ───────────────────────────────────────────────────────────

function Lightbox({ product, onClose }: { product: Product; onClose: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const fullSrc = `/api/order/image?id=${product.id}&t=${product.type}&full=1`;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.88)' }}
      onClick={onClose}>
      <div className="relative max-w-xl w-full" onClick={e => e.stopPropagation()}>
        <button onClick={onClose}
          className="absolute -top-10 right-0 w-8 h-8 flex items-center justify-center rounded-full"
          style={{ background: 'rgba(255,255,255,0.15)' }}>
          <X size={18} color="#fff" />
        </button>
        {/* Show miniature while full image loads */}
        {!loaded && product.imageHref && (
          <img
            src={miniImg(product.imageHref)}
            alt={product.name}
            className="w-full rounded-2xl object-contain"
            style={{ maxHeight: '70vh', filter: 'blur(0px)' }}
          />
        )}
        <img
          src={fullSrc}
          alt={product.name}
          className="w-full rounded-2xl object-contain"
          style={{ maxHeight: '70vh', display: loaded ? 'block' : 'none' }}
          onLoad={() => setLoaded(true)}
        />
        <p className="text-white text-center text-[13px] mt-3 opacity-70 leading-snug px-4">
          {product.name}
        </p>
      </div>
    </div>
  );
}

// ─── Cart Qty Input ───────────────────────────────────────────────────────────

function CartQtyInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [inputVal, setInputVal] = useState(String(value));
  const [editing, setEditing] = useState(false);
  return (
    <input
      type="number"
      min={1}
      value={editing ? inputVal : value}
      onFocus={() => { setEditing(true); setInputVal(String(value)); }}
      onChange={e => setInputVal(e.target.value)}
      onBlur={() => { setEditing(false); const v = parseInt(inputVal); if (v > 0) onChange(v); }}
      className="w-8 text-center text-[13px] font-bold text-gray-900 outline-none bg-transparent"
      style={{ WebkitAppearance: 'none', MozAppearance: 'textfield' } as React.CSSProperties}
    />
  );
}

// ─── Product Row ──────────────────────────────────────────────────────────────

function ProductRow({
  product, cartQty, onAdd, onQtyChange, onImageClick, lang, isTop50, isNewArrival, showZeroPrice = false,
}: {
  product: Product;
  cartQty: number;
  onAdd: () => void;
  onQtyChange: (qty: number) => void;
  onImageClick: () => void;
  lang: Lang;
  isTop50: boolean;
  isNewArrival: boolean;
  showZeroPrice?: boolean;
}) {
  const t = T[lang];
  const { base: baseName, variant } = getVariantDisplay(product);
  const [imgErr, setImgErr] = useState(false);
  const [inputVal, setInputVal] = useState<string>('');
  const [editing, setEditing] = useState(false);

  return (
    <div className="flex items-center gap-3 px-4 py-3"
      style={product.discountPercent
        ? { borderBottom: '1px solid #F0F0F0', background: 'linear-gradient(90deg,#DBEAFE,#fff)', boxShadow: 'inset 3px 0 0 #2563EB' }
        : { borderBottom: '1px solid #F0F0F0' }}>
      {/* Thumbnail */}
      <button
        onClick={product.imageHref && !imgErr ? onImageClick : undefined}
        className="flex-shrink-0 w-14 h-14 rounded-xl overflow-hidden"
        style={{
          background: '#F5F5F5',
          cursor: product.imageHref && !imgErr ? 'zoom-in' : 'default',
        }}>
        {product.imageHref && !imgErr ? (
          <img
            src={miniImg(product.imageHref)}
            alt={product.name}
            className="w-full h-full object-cover"
            onError={() => setImgErr(true)}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Package size={22} color="#D1D5DB" />
          </div>
        )}
      </button>

      {/* Name + code */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          {product.discount && (
            <span className="px-1.5 py-0.5 rounded text-white text-[10px] font-bold flex-shrink-0"
              style={{ background: '#DC2626' }}>
              {product.discountPercent ? `-${product.discountPercent}% ${t.discountBadge}` : t.discountBadge}
            </span>
          )}
          {isNewArrival && (
            <span className="px-1.5 py-0.5 rounded text-white text-[9px] font-bold flex-shrink-0"
              style={{ background: '#3DB851' }}>
              {t.newArrivalBadge}
            </span>
          )}
          {isTop50 && (
            <span className="px-1.5 py-0.5 rounded text-white text-[9px] font-bold flex-shrink-0"
              style={{ background: '#2563EB' }}>
              TOP 50
            </span>
          )}
        </div>
        <p className="text-[13px] font-semibold text-gray-800 leading-snug"
          style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as any}>
          {baseName}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          {variant && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold"
              style={{ background: 'rgba(255,107,53,0.1)', color: '#FF6B35', border: '1px solid rgba(255,107,53,0.2)' }}>
              {variant}
            </span>
          )}
          {displayCode(product) && (
            <span className="text-[11px] text-gray-400">{displayCode(product)}</span>
          )}
        </div>
      </div>

      {/* Price + control */}
      <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
        {(product.price > 0 || showZeroPrice) && (
          <div className="text-right">
            {product.oldPrice && (
              <p className="text-[11px] text-gray-400 line-through whitespace-nowrap leading-none mb-0.5">
                {fmtPrice(product.oldPrice)}
              </p>
            )}
            <p className="text-[13px] font-bold whitespace-nowrap" style={{ color: product.oldPrice ? '#DC2626' : '#111827' }}>
              {fmtPrice(product.price)} <span className="text-[10px] font-normal text-gray-400">{t.sum}</span>
            </p>
          </div>
        )}

        {cartQty === 0 ? (
          <button
            data-testid={`add-to-cart-${product.id}`}
            onClick={onAdd}
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)', boxShadow: '0 3px 10px rgba(255,107,53,0.35)' }}>
            <Plus size={16} color="#fff" />
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onQtyChange(cartQty - 1)}
              className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ background: '#FFF0EB', border: '1px solid #FFD5C5' }}>
              {cartQty === 1 ? <Trash2 size={11} color="#FF6B35" /> : <Minus size={11} color="#FF6B35" />}
            </button>
            <input
              type="number"
              min={1}
              value={editing ? inputVal : cartQty}
              onFocus={() => { setEditing(true); setInputVal(String(cartQty)); }}
              onChange={e => setInputVal(e.target.value)}
              onBlur={() => { setEditing(false); const v = parseInt(inputVal); if (v > 0) onQtyChange(v); }}
              className="w-14 text-center text-[13px] font-bold text-gray-900 outline-none bg-transparent"
              style={{ WebkitAppearance: 'none', MozAppearance: 'textfield' } as React.CSSProperties}
            />
            <button
              onClick={() => onQtyChange(cartQty + 1)}
              className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
              <Plus size={11} color="#fff" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Extract variant label from product name: "Name (S/M/L)" → { base: "Name", variant: "S/M/L" }
function parseVariant(name: string): { base: string; variant: string | null } {
  // Try parentheses pattern first: "Name (variant)"
  let base = name, v: string | null = null;
  const parenMatch = name.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const dashMatch = !parenMatch && name.match(/^(.*?)\s+[–—-]{1,2}\s+(.+)$/);
  if (parenMatch) {
    base = parenMatch[1].trim();
    v = parenMatch[2].trim();
  } else if (dashMatch) {
    base = dashMatch[1].trim();
    v = dashMatch[2].trim();
  }
  if (!v) return { base: name, variant: null };
  // \b relies on \w, which does not match Cyrillic letters — so a plain \b
  // right after a Cyrillic word never fires (e.g. /год\b/ never matched, and
  // /мг|МЕ.../ without any boundary matched inside unrelated words like
  // "6 метр" via "ме"). Use a lookahead for "not immediately followed by
  // another letter" instead, so these only match whole abbreviations.
  const notFollowedByLetter = '(?![а-яёА-ЯЁa-zA-Z])';
  // Only show size/color/model chips — skip expiry dates, dosage info, descriptions
  const skip =
    v.length > 40 ||                              // too long = description
    new RegExp(`\\d\\s*(мг|МЕ|мкг|ЕПК|DGK)${notFollowedByLetter}`, 'i').test(v) || // dosage with numbers: "500 мг", "300 МЕ"
    /D3[-–\s]/i.test(v) ||                        // "D3-300" vitamin
    new RegExp(`год${notFollowedByLetter}`, 'i').test(v) || // expiry year
    /=/.test(v) ||                                // formula "1 таб. = ..."
    /^для\s/i.test(v) ||                          // "для косметологии..."
    /таб\.|кап\.|амп\./i.test(v) ||              // dosage form abbreviations
    /ср\.год/i.test(v);                           // "ср.год. 2027"
  return { base, variant: skip ? null : v };
}

// Prefer MoySklad's structured variant characteristic (o'lcham/rang) over
// name-parsing — falls back to parseVariant only for products without it.
function getVariantDisplay(product: Product): { base: string; variant: string | null } {
  if (product.variantLabel) {
    const escaped = product.variantLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const trailingParen = new RegExp(`\\s*\\(${escaped}\\)\\s*$`, 'i');
    const base = product.name.replace(trailingParen, '').trim() || product.name;
    return { base, variant: product.variantLabel };
  }
  return parseVariant(product.name);
}

// ─── Katalog yuklanish animatsiyasi ──────────────────────────────────────────

function CatalogLoader({ lang }: { lang: Lang }) {
  return (
    <div className="px-3 lg:px-4 pt-3 lg:mx-4">
      <div className="flex flex-col items-center justify-center py-8 gap-3">
        <p className="text-[14px] font-semibold flex items-center justify-center flex-wrap gap-x-2 gap-y-1 text-center px-4" style={{ color: '#18181b' }}>
          <Package size={17} color="#E8491D" strokeWidth={2.2} />
          {lang === 'uz' ? 'Bir soniya, mahsulotlar siz uchun yuklanmoqda' : 'Секунду, загружаем товары для вас'}
          <span className="loader-dots inline-flex gap-0.5">
            <i /><i /><i />
          </span>
        </p>
        <div className="loader-bar relative w-48 h-1 rounded-full overflow-hidden" style={{ background: '#F0F0F0' }} />
      </div>
      {/* Mahsulot kartalari skeleti */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="rounded-2xl overflow-hidden bg-white" style={{ border: '1px solid #F0F0F0' }}>
            <div className="aspect-square skeleton-shimmer" />
            <div className="p-3 flex flex-col gap-2">
              <div className="h-3 rounded skeleton-shimmer" />
              <div className="h-3 w-2/3 rounded skeleton-shimmer" />
              <div className="flex items-center justify-between mt-2">
                <div className="h-5 w-1/2 rounded skeleton-shimmer" />
                <div className="w-8 h-8 rounded-xl skeleton-shimmer" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Aksiya banneri (tayyor rasm: desktop va mobil uchun alohida) ────────────

const BANNER_INTERVAL_MS = 5000;

// Dori qutichalari banneri bosilganda ochiladigan kategoriya: "8. Таблетницы"
const PILLBOX_CAT_ID = '23521418-e1ea-11ee-0a80-01b700004f86';

function PromoBanner({ product, onOpenCategory }: { product: Product | null; onOpenCategory: (catId: string) => void }) {
  const end = Date.parse(product?.promoUntil || '');
  // Aksiya tugagach Satellit banneri o'zi yashirinadi (qolgan bannerlar qoladi)
  const [active, setActive] = useState(() => Date.now() < end);
  useEffect(() => {
    if (!active) return;
    // setTimeout 24.8 kundan uzun kechikishni qabul qilmaydi — shuning uchun cheklaymiz
    const id = setTimeout(() => setActive(Date.now() < end), Math.min(Math.max(0, end - Date.now()), 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [active, end]);
  const showPromo = !!product && Number.isFinite(end) && active;

  const slides = [
    { key: 'yangi-mahsulotlar', alt: 'Yangi mahsulotlar keldi', desktop: '/images/promo/yangi-mahsulotlar-banner.webp', mobile: '/images/promo/yangi-mahsulotlar-banner-mobile.webp', catId: UMMED_CAT_ID },
    ...(showPromo ? [{ key: 'satellit', alt: product!.name, desktop: '/images/promo/satellit-banner-desktop-v2.webp', mobile: '/images/promo/satellit-banner-mobile-v2.webp', catId: '' }] : []),
    { key: 'dori-qutichalari', alt: 'Ummed dori qutichalari', desktop: '/images/promo/dori-qutichalari-banner.webp', mobile: '/images/promo/dori-qutichalari-banner-mobile.webp', catId: PILLBOX_CAT_ID },
  ];
  const count = slides.length;

  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const current = Math.min(idx, count - 1);
  const go = (next: number) => setIdx(((next % count) + count) % count);

  // Har 5 soniyada keyingi bannerga o'tadi; qo'lda o'tkazilsa taymer qaytadan boshlanadi
  useEffect(() => {
    if (count < 2 || paused) return;
    const id = setTimeout(() => setIdx(i => (i + 1) % count), BANNER_INTERVAL_MS);
    return () => clearTimeout(id);
  }, [current, count, paused]);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-white select-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={e => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}>
      <div className="flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${current * 100}%)` }}>
        {slides.map((s, i) => (
          <div key={s.key} aria-hidden={i !== current}
            onClick={s.catId ? () => onOpenCategory(s.catId) : undefined}
            className={`relative w-full flex-shrink-0 flex items-center overflow-hidden ${s.catId ? 'cursor-pointer' : ''}`}>
            {/* Mobil versiyasi yo'q keng banner: bo'sh joyni shu rasmning xira foni to'ldiradi */}
            {s.mobile === s.desktop && (
              <img src={s.desktop} alt="" draggable={false}
                className="lg:hidden absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-70" />
            )}
            <picture className="relative block w-full">
              <source media="(min-width: 1024px)" srcSet={s.desktop} />
              <img src={s.mobile} alt={s.alt} draggable={false} className="block w-full h-auto" />
            </picture>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button type="button" aria-label="Oldingi banner" onClick={() => go(current - 1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-white/85 hover:bg-white shadow-md flex items-center justify-center text-gray-800 transition-colors">
            <ChevronLeft size={20} />
          </button>
          <button type="button" aria-label="Keyingi banner" onClick={() => go(current + 1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 lg:w-10 lg:h-10 rounded-full bg-white/85 hover:bg-white shadow-md flex items-center justify-center text-gray-800 transition-colors">
            <ChevronRight size={20} />
          </button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
            {slides.map((s, i) => (
              <button key={s.key} type="button" aria-label={`${i + 1}-banner`} onClick={() => go(i)}
                className={`h-1.5 rounded-full transition-all ${i === current ? 'w-5 bg-white shadow' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Product Card (Grid View) ─────────────────────────────────────────────────

function ProductCard({
  product, cartQty, onAdd, onQtyChange, onImageClick, lang, isTop50, isNewArrival, showZeroPrice = false,
}: {
  product: Product;
  cartQty: number;
  onAdd: () => void;
  onQtyChange: (qty: number) => void;
  onImageClick: () => void;
  lang: Lang;
  isTop50: boolean;
  isNewArrival: boolean;
  showZeroPrice?: boolean;
}) {
  const t = T[lang];
  const { base: baseName, variant } = getVariantDisplay(product);
  const fullSrc = `/api/order/image?id=${product.id}&t=${product.type}&full=1`;
  const miniSrc = product.imageHref ? miniImg(product.imageHref) : '';
  const [imgSrc, setImgSrc] = useState(miniSrc || fullSrc);
  const [imgErr, setImgErr] = useState(false);

  function handleImgError() {
    if (imgSrc === miniSrc && fullSrc) {
      setImgSrc(fullSrc);
    } else {
      setImgErr(true);
    }
  }

  return (
    <div className={`relative flex flex-col rounded-2xl overflow-hidden ${product.discountPercent ? 'promo-shine' : ''}`}
      style={product.discountPercent
        ? { background: 'linear-gradient(160deg,#2EAEE4 0%,#1592D4 50%,#0B6DB0 100%)', border: 'none', boxShadow: '0 10px 28px -6px rgba(21,146,212,0.5)' }
        : { background: '#fff', border: '1px solid #F0F0F0', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
      {/* Image */}
      <button
        onClick={product.imageHref && !imgErr ? onImageClick : undefined}
        className={product.discountPercent
          ? 'relative m-2 mb-0 aspect-square overflow-hidden rounded-xl'
          : 'relative w-full aspect-square overflow-hidden'}
        style={{
          background: product.discountPercent ? '#fff' : '#F8F8F8',
          cursor: product.imageHref && !imgErr ? 'zoom-in' : 'default',
        }}>
        {!imgErr ? (
          <img
            src={imgSrc}
            alt={product.name}
            className="w-full h-full object-contain transition-transform duration-300 hover:scale-105"
            onError={handleImgError}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Package size={32} color="#D1D5DB" />
          </div>
        )}
        {(isNewArrival || isTop50 || product.discount) && (
          <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
            {product.discountPercent ? (
              <div className="px-2 py-1 rounded-lg text-white font-extrabold leading-none"
                style={{ background: 'linear-gradient(135deg,#FF3B1F,#DC2626)', boxShadow: '0 4px 12px rgba(220,38,38,0.45)' }}>
                <span className="text-[15px]">-{product.discountPercent}%</span>
                <span className="block text-[8px] font-bold uppercase mt-0.5" style={{ letterSpacing: '0.06em' }}>{t.discountBadge}</span>
              </div>
            ) : product.discount && (
              <div className="px-1.5 py-0.5 rounded-md text-white text-[10px] font-bold"
                style={{ background: '#DC2626', letterSpacing: '0.03em' }}>
                {t.discountBadge}
              </div>
            )}
            {isNewArrival && (
              <div className="px-1.5 py-0.5 rounded-md text-white text-[9px] font-bold"
                style={{ background: '#3DB851', letterSpacing: '0.03em' }}>
                {t.newArrivalBadge}
              </div>
            )}
            {isTop50 && (
              <div className="px-1.5 py-0.5 rounded-md text-white text-[9px] font-bold"
                style={{ background: '#2563EB', letterSpacing: '0.03em' }}>
                TOP 50
              </div>
            )}
          </div>
        )}
        {cartQty > 0 && (
          <div className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold"
            style={{ background: product.discountPercent ? '#3DB851' : '#FF6B35' }}>
            {cartQty}
          </div>
        )}
      </button>

      {/* Info */}
      <div className="flex flex-col flex-1 p-3 gap-2">
        <div className="flex-1">
          <p className={`text-[12px] font-semibold leading-snug ${product.discountPercent ? 'text-white' : 'text-gray-800'}`}
            style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as any}>
            {baseName}
          </p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {variant && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold"
                style={product.discountPercent
                  ? { background: 'rgba(255,255,255,0.18)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)' }
                  : { background: 'rgba(255,107,53,0.1)', color: '#FF6B35', border: '1px solid rgba(255,107,53,0.25)' }}>
                {variant}
              </span>
            )}
            {displayCode(product) && (
              <span className={`text-[10px] ${product.discountPercent ? 'text-white/80' : 'text-gray-400'}`}>{displayCode(product)}</span>
            )}
          </div>
        </div>

        <div className={`flex items-center justify-between gap-1 mt-auto ${product.discountPercent ? 'flex-wrap gap-y-2' : ''}`}>
          {(product.price > 0 || showZeroPrice) ? (
            product.oldPrice ? (
              <div className="leading-tight min-w-0 flex-shrink">
                <p className="text-[11px] font-semibold line-through" style={{ color: 'rgba(6,40,74,0.55)' }}>{fmtPrice(product.oldPrice)}</p>
                <p className="text-[17px] font-extrabold text-white whitespace-nowrap" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.15)' }}>
                  {fmtPrice(product.price)} <span className="text-[10px] font-medium text-white/80">{t.sum}</span>
                </p>
              </div>
            ) : (
              <p className="text-[12px] font-bold text-gray-900 leading-tight min-w-0 flex-shrink">
                {fmtPrice(product.price)}<br />
                <span className="text-[9px] font-normal text-gray-400">{t.sum}</span>
              </p>
            )
          ) : <div />}

          {cartQty === 0 ? (
            <button
              onClick={e => { e.stopPropagation(); onAdd(); }}
              className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${product.discountPercent ? 'promo-add' : ''}`}
              style={product.discountPercent
                ? { background: 'linear-gradient(135deg,#4CD263,#3DB851)' }
                : { background: 'linear-gradient(135deg,#FF6B35,#FF4500)', boxShadow: '0 3px 8px rgba(255,107,53,0.35)' }}>
              <Plus size={15} color="#fff" strokeWidth={product.discountPercent ? 3 : 2} />
            </button>
          ) : (
            <div className={`flex items-center gap-0.5 flex-shrink-0 ${product.discountPercent ? 'ml-auto p-1 rounded-xl bg-white shadow-md' : ''}`} onClick={e => e.stopPropagation()}>
              <button
                onClick={() => onQtyChange(cartQty - 1)}
                className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={product.discountPercent
                  ? { background: '#E9F8EC', border: '1px solid #BFE9C8' }
                  : { background: '#FFF0EB', border: '1px solid #FFD5C5' }}>
                {cartQty === 1
                  ? <Trash2 size={11} color={product.discountPercent ? '#3DB851' : '#FF6B35'} />
                  : <Minus size={11} color={product.discountPercent ? '#3DB851' : '#FF6B35'} />}
              </button>
              <CartQtyInput value={cartQty} onChange={onQtyChange} />
              <button
                onClick={() => onQtyChange(cartQty + 1)}
                className="w-7 h-7 rounded-xl flex items-center justify-center"
                style={{ background: product.discountPercent ? 'linear-gradient(135deg,#4CD263,#3DB851)' : 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                <Plus size={11} color="#fff" />
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function OrderPageContent({
  submitApiUrl = '/api/order/submit',
  requireCompanyAddress = false,
  lockedPriceMode,
}: {
  submitApiUrl?: string;
  requireCompanyAddress?: boolean;
  // Berilsa: narx turi qat'iy (masalan /med-devices), tanlash/almashtirish ko'rsatilmaydi
  lockedPriceMode?: PriceMode;
}) {
  const [lang, setLang] = useState<Lang>('uz');
  const t = T[lang];

  const [view, setView] = useState<View>('landing');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [selectedPriceType, setSelectedPriceType] = useState<PriceType | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [priceMode, setPriceMode] = useState<PriceMode | null>(null);
  const [priceModeReady, setPriceModeReady] = useState(false);
  const [priceChooserOpen, setPriceChooserOpen] = useState(false);
  // Oxirgi so'ralgan narx turi — eskirgan (boshqa narx turidagi) javob ustiga yozmasligi uchun
  const latestPtIdRef = useRef('');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPriceMode(lockedPriceMode || readPriceMode());
      setPriceModeReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const [selectedCat, setSelectedCat] = useState<string | null>(null); // can be parent or child ID
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, CartItem>>({});
  const [cartHydrated, setCartHydrated] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [successOrderName, setSuccessOrderName] = useState('');
  const [orderHistory, setOrderHistory] = useState<HistoryOrder[]>([]);
  const [historyBackView, setHistoryBackView] = useState<View>('landing');
  const [historyDetail, setHistoryDetail] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setOrderHistory(parseHistory()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const [rating, setRating] = useState(0);
  const [ratingHover, setRatingHover] = useState(0);
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingCommentSent, setRatingCommentSent] = useState(false);
  const [showDeliveryConfirm, setShowDeliveryConfirm] = useState(false);
  const [lightboxProduct, setLightboxProduct] = useState<Product | null>(null);
  const [mobileCatOpen, setMobileCatOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_PRODUCT_LIMIT);
  const [displayMode, setDisplayMode] = useState<'list' | 'grid'>('grid');
  const [linkCopied, setLinkCopied] = useState(false);

  function copyShareLink() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1500);
    }).catch(() => {});
  }

  // Telegram in-app browser dark mode fix: force light text on all inputs
  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'order-input-color-fix';
    style.textContent = 'input,textarea{color:#111111!important;-webkit-text-fill-color:#111111!important}input::placeholder,textarea::placeholder{color:#B0B0B0!important;-webkit-text-fill-color:#B0B0B0!important;font-weight:400!important;opacity:1!important}';
    document.head.appendChild(style);
    return () => { document.getElementById('order-input-color-fix')?.remove(); };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = localStorage.getItem('order-display-mode') as 'list' | 'grid' | null;
      if (saved) setDisplayMode(saved);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Birinchi marta kirganlar uchun podskazka (kategoriya, ko'rinish va til tugmalari haqida)
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('category');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (!localStorage.getItem('order-onboarding-seen-v3')) setShowOnboarding(true);
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const onboardingSteps: OnboardingStep[] = ['category', 'display', 'language'];
  function nextOnboardingStep() {
    const currentIndex = onboardingSteps.indexOf(onboardingStep);
    if (currentIndex >= onboardingSteps.length - 1) {
      dismissOnboarding();
      return;
    }
    setOnboardingStep(onboardingSteps[currentIndex + 1]);
  }
  function dismissOnboarding() {
    setShowOnboarding(false);
    try { localStorage.setItem('order-onboarding-seen-v3', '1'); } catch {}
  }

  // Sotilgan miqdori bo'yicha TO'LIQ tartiblangan ro'yxat (50 tadan ancha katta bo'lishi mumkin) —
  // ba'zi ko'p sotilgan mahsulotlar omborda vaqtincha tugab qolgan bo'lishi mumkin, shuning uchun
  // pastda shulardan HOZIR SOTUVDA BOR birinchi 50 tasi tanlab olinadi (top50DisplayList).
  const [top50Ranked, setTop50Ranked] = useState<string[]>([]);
  useEffect(() => {
    fetch('/api/order/topsales', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        setTop50Ranked(d.top50Ranked ?? []);
      })
      .catch(() => {});
  }, []);
  // Har bir aniq mahsulot/modifikatsiyaning o'rni — kichikroq raqam = ko'proq sotilgan
  const top50RankMap = useMemo(
    () => new Map(top50Ranked.map((id, i) => [id, i])),
    [top50Ranked]
  );
  // Hozir sotuvda bor (katalogda mavjud) mahsulotlardan eng ko'p sotilgan 50 tasi, ketma-ket tartibda
  const top50DisplayList = useMemo(() => {
    const matched = products.filter(p => top50RankMap.has(p.id));
    matched.sort((a, b) => top50RankMap.get(a.id)! - top50RankMap.get(b.id)!);
    return matched.slice(0, 50);
  }, [products, top50RankMap]);
  const top50DisplaySet = useMemo(
    () => new Set(top50DisplayList.map(p => p.id)),
    [top50DisplayList]
  );

  const [formName, setFormName] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Restore form from localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem('order-form') || '{}');
        if (saved.name) setFormName(saved.name);
        if (saved.company) setFormCompany(saved.company);
        if (saved.phone) setFormPhone(saved.phone);
        if (saved.address) setFormAddress(saved.address);
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Save form to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('order-form', JSON.stringify({ name: formName, company: formCompany, phone: formPhone, address: formAddress }));
    } catch {}
  }, [formName, formCompany, formPhone, formAddress]);

  const loadCatalog = useCallback(async (ptId = '', opts: { background?: boolean } = {}) => {
    latestPtIdRef.current = ptId;
    if (!opts.background) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const url = ptId ? `/api/order/catalog?priceTypeId=${ptId}` : '/api/order/catalog';
      const res = await fetch(url, { cache: 'no-store' });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      // Mijoz shu orada narx turini almashtirgan bo'lsa, eski javobni ko'rsatmaymiz
      if (latestPtIdRef.current !== ptId) return;
      const nextProducts = (json.products || []).filter((p: Product) => p.categoryName !== 'Прочее' && p.rootCategoryName !== 'Прочее');
      const nextCategories = (json.categories || [])
        .filter((c: Category) => c.name !== 'Прочее')
        .map((c: Category) => ({ ...c, children: c.children.filter(ch => ch.name !== 'Прочее') }));
      const nextPriceTypes = json.priceTypes || [];
      const nextSelectedPriceType = json.selectedPriceType || null;
      setProducts(nextProducts);
      setCart(prev => reconcileCart(prev, nextProducts));
      setCategories(nextCategories);
      setPriceTypes(nextPriceTypes);
      setSelectedPriceType(nextSelectedPriceType);
      writeCatalogCache(ptId, {
        products: nextProducts,
        categories: nextCategories,
        priceTypes: nextPriceTypes,
        selectedPriceType: nextSelectedPriceType,
      });
    } catch (e: any) {
      // Fon rejimida (keshdan ko'rsatilgandan keyingi yangilanish) xatoni jim yutamiz —
      // foydalanuvchi allaqachon eski (lekin ishlaydigan) ma'lumotni ko'rib turibdi.
      if (!opts.background && latestPtIdRef.current === ptId) {
        setLoadError(e.message);
        track('catalog_load_failed', { lang });
      }
    } finally {
      if (!opts.background && latestPtIdRef.current === ptId) setLoading(false);
    }
  }, []);

  // Tanlangan narx turidagi katalogni ko'rsatish: keshda bo'lsa darhol, fon rejimida yangilanadi
  const showCatalogFor = useCallback((ptId: string, foreground: boolean) => {
    const cached = readCatalogCache(ptId);
    if (cached) {
      setProducts(cached.products);
      setCart(prev => reconcileCart(prev, cached.products));
      setCategories(cached.categories);
      setPriceTypes(cached.priceTypes);
      setSelectedPriceType(cached.selectedPriceType);
      setLoading(false);
      loadCatalog(ptId, { background: true });
    } else {
      loadCatalog(ptId, { background: !foreground });
    }
  }, [loadCatalog]);

  // Katalogni ochish: keshda bo'lsa darhol ko'rsatamiz (qayta yuklanmaydi), fon rejimida yangilaymiz.
  // Kesh bo'lmasa (birinchi tashrif) — oddiy yuklash spinneri bilan.
  const openCatalog = useCallback(() => {
    setView('catalog');
    track('catalog_opened', { lang });
    showCatalogFor(priceTypeIdFor(lockedPriceMode || readPriceMode() || 'full'), true);
  }, [showCatalogFor, lockedPriceMode]);

  // Landingdagi narx tugmalari: tanlovni saqlab, katalogni shu narxlarda ochadi
  function openCatalogWith(mode: PriceMode) {
    if (!lockedPriceMode) { try { localStorage.setItem(PRICE_MODE_STORAGE_KEY, mode); } catch {} }
    setPriceMode(mode);
    track('price_mode_selected', { mode, lang });
    openCatalog();
  }

  // Narx turini tanlash/almashtirish: katalog va savatdagi narxlar shu turga o'tadi
  function choosePriceMode(mode: PriceMode) {
    try { localStorage.setItem(PRICE_MODE_STORAGE_KEY, mode); } catch {}
    setPriceMode(mode);
    setPriceChooserOpen(false);
    track('price_mode_selected', { mode, lang });
    showCatalogFor(priceTypeIdFor(mode), view === 'catalog');
  }

  // Kategoriya oynasi ochiqligida orqa fon (mahsulotlar) skroll bo'lmasin
  useEffect(() => {
    if (!mobileCatOpen) return;
    const scrollY = window.scrollY;
    const body = document.body;
    const prev = { position: body.style.position, top: body.style.top, width: body.style.width };
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.width = '100%';
    return () => {
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.width = prev.width;
      window.scrollTo(0, scrollY);
    };
  }, [mobileCatOpen]);

  // Ulashilgan havoladan (?cat=&q=) kategoriya/qidiruvni tiklash va katalogni ochish
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const params = new URLSearchParams(window.location.search);
        const cat = params.get('cat');
        const q = params.get('q');
        if (cat || q) {
          if (cat) setSelectedCat(cat);
          if (q) setSearch(q);
          openCatalog();
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kategoriya/qidiruvni URL bilan sinxronlash — ulashish uchun havola shu holatni saqlaydi
  useEffect(() => {
    if (view !== 'catalog') return;
    const params = new URLSearchParams();
    if (selectedCat) params.set('cat', selectedCat);
    if (search) params.set('q', search);
    const qs = params.toString();
    const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', newUrl);
  }, [view, selectedCat, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCart(parseStoredCart());
      setCartHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    storeCart(cart);
  }, [cart, cartHydrated]);

  // Mahsulot rasmlarini qurilmada saqlab qo'yuvchi service worker (public/order-sw.js)
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/order-sw.js', { scope: '/order' }).catch(() => {});
    }
  }, []);

  // loadCatalog is called when user taps CTA on landing screen (not on mount)
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisibleCount(INITIAL_PRODUCT_LIMIT);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedCat, search, selectedPriceType?.id]);

  const cartItems = Object.values(cart);
  const cartCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  const cartTotal = cartItems.reduce((s, i) => s + i.product.price * i.quantity, 0);

  // Savatga mahsulot qo'shilganda pastki panel "silkinib", ichidan yaltiroq o'tadi — e'tibor tortish uchun
  const cartBarRef = useRef<HTMLButtonElement>(null);
  const priceCtaRef = useRef<HTMLDivElement>(null);
  // Landingda tugma/havoladan boshqa joy bosilsa — narx tugmalarini silkitib, ularni bosishga undash
  function nudgePriceButtons(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return;
    const el = priceCtaRef.current;
    if (!el) return;
    el.classList.remove('cta-attention');
    void el.offsetWidth; // animatsiyani qaytadan boshlash uchun
    el.classList.add('cta-attention');
  }
  const prevCartTotal = useRef(cartTotal);
  useEffect(() => {
    const el = cartBarRef.current;
    if (el && cartTotal > prevCartTotal.current) {
      el.classList.remove('cart-bar-bump');
      void el.offsetWidth; // animatsiyani qaytadan boshlash uchun
      el.classList.add('cart-bar-bump');
    }
    prevCartTotal.current = cartTotal;
  }, [cartTotal]);

  function addToCart(p: Product) {
    setCart(prev => ({ ...prev, [p.id]: { product: p, quantity: (prev[p.id]?.quantity || 0) + 1 } }));
  }

  function setQty(productId: string, qty: number) {
    if (qty <= 0) {
      setCart(prev => { const n = { ...prev }; delete n[productId]; return n; });
    } else {
      setCart(prev => ({ ...prev, [productId]: { ...prev[productId], quantity: qty } }));
    }
  }

  // When a parent category is selected, include products from all its subcategories
  const selectedCatDescendants = useMemo<Set<string> | null>(() => {
    if (!selectedCat) return null;
    const cat = categories.find(c => c.id === selectedCat);
    if (cat) return new Set(cat.descendantIds);
    return new Set([selectedCat]);
  }, [selectedCat, categories]);

  const selectedCatName = useMemo(() => {
    if (!selectedCat) return '';
    if (selectedCat === TOP50_CAT_ID) return t.top50Cat;
    if (selectedCat === UMMED_CAT_ID) return t.ummedCat;
    return categories.find(c => c.id === selectedCat)?.name
      || categories.flatMap(c => c.children).find(ch => ch.id === selectedCat)?.name
      || '';
  }, [selectedCat, categories, t]);

  const filteredProducts = useMemo(() => {
    const isTop50View = selectedCat === TOP50_CAT_ID;
    // TOP 50 ko'rinishida — allaqachon eng ko'p sotilgandan kamayib boruvchi ketma-ket
    // tartibda tanlangan 50 ta mavjud mahsulot ustida qidiruv qilinadi
    const base = isTop50View ? top50DisplayList : products;
    const q = search.trim().toLowerCase();
    const normQueryWords = q ? normalizeSearch(q).split(' ').filter(Boolean) : [];
    const scores = new Map<string, number>();
    const filtered = base.filter(p => {
      const matchCat = isTop50View
        || (selectedCat === UMMED_CAT_ID ? isUmmedProduct(p) : !selectedCat || !!(p.categoryId && selectedCatDescendants?.has(p.categoryId)));
      if (!matchCat) return false;
      if (!q) return true;
      const s = searchScore(q, normQueryWords, p);
      if (s < 0) return false;
      scores.set(p.id, s);
      return true;
    });
    // Qidiruvda — eng aniq mos kelganlar birinchi
    if (q) {
      return [...filtered].sort((a, b) =>
        (scores.get(a.id)! - scores.get(b.id)!)
        || (isTop50View ? 0 : (b.discountPercent || 0) - (a.discountPercent || 0)));
    }
    // Aksiyadagi (foizli chegirma) mahsulotlar doim eng birinchi;
    // "Barcha mahsulotlar" ko'rinishida — keyin boshqa chegirmali mahsulotlar
    if (!isTop50View) {
      return [...filtered].sort((a, b) =>
        (b.discountPercent || 0) - (a.discountPercent || 0)
        || (!selectedCat ? Number(!!b.discount) - Number(!!a.discount) : 0));
    }
    return filtered;
  }, [products, selectedCat, selectedCatDescendants, search, top50DisplayList]);
  const promoProduct = useMemo(
    () => products.find(p => p.promoUntil && p.discountPercent && Date.parse(p.promoUntil) > Date.now()) || null,
    [products]
  );
  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  // Ro'yxat oxiriga yaqinlashganda keyingi mahsulotlar avtomatik yuklanadi
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const hasMoreProducts = visibleProducts.length < filteredProducts.length;
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMoreProducts) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) setVisibleCount(c => c + PRODUCT_LIMIT_STEP);
    }, { rootMargin: '600px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreProducts, visibleProducts.length, view, loading]);

  // Ro'yxatdagi rasmlarni orqa fonda oldindan yuklab qo'yamiz — scroll qilganda
  // bo'sh kvadratlar kutib turmasin. Avval ekrandagi rasmlar yuklanishi uchun biroz kutiladi,
  // so'ng bir vaqtda 6 tadan, brauzer keshiga olinadi.
  useEffect(() => {
    let cancelled = false;
    const queue = visibleProducts
      .map(p => p.imageHref)
      .filter(h => h && !prefetchedImages.has(h));
    const worker = async () => {
      while (!cancelled && queue.length) {
        const href = queue.shift()!;
        if (prefetchedImages.has(href)) continue;
        prefetchedImages.add(href);
        await new Promise<void>(resolve => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = img.onerror = () => resolve();
          img.src = miniImg(href);
        });
      }
    };
    const timer = setTimeout(() => {
      for (let i = 0; i < 6; i++) worker();
    }, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [visibleProducts]);

  async function handleSubmit() {
    const errors: Record<string, string> = {};
    if (!formName.trim()) errors.name = t.nameRequired;
    if (!formPhone.trim()) errors.phone = t.phoneRequired;
    else if (formPhone.replace(/\D/g, '').length < 9) errors.phone = t.phoneInvalid;
    if (requireCompanyAddress) {
      if (!formCompany.trim()) errors.company = lang === 'uz' ? 'Dorixona nomi kiritish majburiy' : 'Введите название аптеки';
      if (!formAddress.trim()) errors.address = lang === 'uz' ? 'Manzil kiritish majburiy' : 'Введите адрес доставки';
    }
    if (Object.keys(errors).length) { setFormErrors(errors); return; }

    setSubmitting(true);
    try {
      const res = await fetch(submitApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: (window as any).Telegram?.WebApp?.initData ? 'telegram' : 'web',
          customer: { name: formName.trim(), company: formCompany.trim(), phone: formPhone.trim(), address: formAddress.trim() },
          items: cartItems.map(i => ({
            productId: i.product.id,
            type: i.product.type,
            name: i.product.name,
            quantity: i.quantity,
            price: i.product.price,
          })),
          priceMode: priceMode || 'full',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        const err: any = new Error(json.error || 'Submit failed');
        // 4xx (validatsiya, rate-limit) — server matnini mijozga ko'rsatamiz
        if (res.status >= 400 && res.status < 500 && json.error) err.userMessage = json.error;
        throw err;
      }
      track('order_submitted', { item_count: cartItems.length, lang });
      setSuccessOrderName(json.orderName || '');
      try {
        const entry: HistoryOrder = {
          name: json.orderName || '',
          date: new Date().toISOString(),
          total: cartTotal,
          items: cartItems.map(i => ({ name: i.product.name, quantity: i.quantity, product: i.product })),
          customer: { name: formName.trim(), company: formCompany.trim(), phone: formPhone.trim(), address: formAddress.trim() },
        };
        const next = [entry, ...parseHistory()].slice(0, HISTORY_LIMIT);
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        setOrderHistory(next);
      } catch {}
      setCart({});
      setFormName(''); setFormCompany(''); setFormPhone(''); setFormAddress('');
      try { localStorage.removeItem('order-form'); } catch {}
      setView('success');
      try {
        const tg = (window as any).Telegram?.WebApp;
        const chatId = tg?.initDataUnsafe?.user?.id;
        if (chatId) {
          await fetch('https://ummed-bot-production.up.railway.app/order-confirmed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId }),
          });
        }
        tg?.close();
      } catch {}
    } catch (e: any) {
      track('order_submit_failed', { item_count: cartItems.length, lang });
      console.error('order submit xato:', e);
      setFormErrors({ submit: e?.userMessage || t.submitError });
    } finally {
      setSubmitting(false);
    }
  }

  // ─── LANDING VIEW ─────────────────────────────────────────────────────────

  // Kirishda (yoki sarlavhadagi tugma orqali) narx turini tanlash oynasi
  function renderPriceChooser() {
    if (!priceModeReady || (priceMode && !priceChooserOpen)) return null;
    const options: { mode: PriceMode; title: string; desc: string; color: string; bg: string }[] = lang === 'uz'
      ? [
          { mode: 'full', title: "100% to'lov", desc: "Bir yo'la to'liq to'lov", color: '#E8491D', bg: '#FFF0EB' },
          { mode: 'installment', title: "Muddatli to'lov", desc: "25% oldindan, qolgani 1 oy ichida", color: '#3DB851', bg: '#E9F8EC' },
        ]
      : [
          { mode: 'full', title: 'Оплата 100%', desc: 'Полная оплата сразу', color: '#E8491D', bg: '#FFF0EB' },
          { mode: 'installment', title: 'Рассрочка', desc: '25% сразу, остаток в течение 1 месяца', color: '#3DB851', bg: '#E9F8EC' },
        ];
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center px-4 bg-black/40 backdrop-blur-[2px]"
        onClick={() => { if (priceMode) setPriceChooserOpen(false); }}>
        <div className="relative w-full max-w-sm rounded-3xl bg-white p-6"
          style={{ boxShadow: '0 24px 60px rgba(0,0,0,0.2)' }}
          onClick={e => e.stopPropagation()}
          role="dialog" aria-modal="true">
          {priceMode && (
            <button onClick={() => setPriceChooserOpen(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100"
              aria-label={lang === 'uz' ? 'Yopish' : 'Закрыть'}>
              <X size={16} />
            </button>
          )}
          <h2 className="text-[18px] font-bold text-gray-900 pr-8">
            {lang === 'uz' ? 'Narx turini tanlang' : 'Выберите тип цены'}
          </h2>
          <p className="text-[13px] text-gray-500 mt-1">
            {lang === 'uz'
              ? "Tanlovingizga qarab narxlar ko'rsatiladi. Keyin o'zgartirish mumkin."
              : 'Цены будут показаны по вашему выбору. Позже можно изменить.'}
          </p>
          <div className="mt-5 flex flex-col gap-3">
            {options.map(o => {
              const active = priceMode === o.mode;
              return (
                <button key={o.mode} onClick={() => choosePriceMode(o.mode)}
                  className="w-full text-left rounded-2xl px-4 py-3.5 border-2 transition-transform active:scale-[0.98]"
                  style={{ borderColor: active ? o.color : '#EEEEEE', background: active ? o.bg : '#fff' }}>
                  <span className="block text-[15px] font-bold" style={{ color: o.color }}>{o.title}</span>
                  <span className="block text-[12px] text-gray-500 mt-0.5">{o.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (view === 'landing') {
    const cartCount2 = Object.values(cart).reduce((s, i) => s + i.quantity, 0);
    const features = lang === 'uz'
      ? [
          { Icon: Package, label: '700+ mahsulot assortimenti', bg: '#E8491D' },
          { Icon: BadgePercent, label: 'Qulay narxlar va chegirmalar', bg: '#3DB851' },
          { Icon: Truck, label: 'Tezkor yetkazib berish', bg: '#E8491D' },
        ]
      : [
          { Icon: Package, label: 'Ассортимент 700+ товаров', bg: '#E8491D' },
          { Icon: BadgePercent, label: 'Удобные цены и скидки', bg: '#3DB851' },
          { Icon: Truck, label: 'Быстрая доставка', bg: '#E8491D' },
        ];
    const mockItems = lang === 'uz'
      ? [
          { name: 'Shprits insulinovyi 1ml', qty: 2, bg: '#FFE7DD' },
          { name: 'Tonometr mexanik', qty: 1, bg: '#DFF5E5' },
          { name: "Test polosalari №50", qty: 3, bg: '#FFE7DD' },
        ]
      : [
          { name: 'Шприц инсулиновый 1мл', qty: 2, bg: '#FFE7DD' },
          { name: 'Тонометр механический', qty: 1, bg: '#DFF5E5' },
          { name: 'Тест полоски №50', qty: 3, bg: '#FFE7DD' },
        ];
    return (
      <div className="min-h-screen relative overflow-hidden bg-white flex flex-col"
        onClick={nudgePriceButtons}
        style={{ fontFamily: '"Satoshi", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>

        {/* Dot-grid texture, fading toward edges */}
        <div className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(10,10,10,0.08) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(ellipse 70% 60% at 65% 35%, #000 20%, transparent 90%)',
            WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 65% 35%, #000 20%, transparent 90%)',
          }}
        />

        {/* ── Header ── */}
        <header className="relative z-10 flex items-center gap-3 px-5 sm:px-8 py-4 border-b"
          style={{ borderColor: 'rgba(0,0,0,0.06)' }}>
          <img src="/logo.webp" alt="Ummed" style={{ width: 34, height: 34, objectFit: 'contain' }} />
          <span className="text-xl font-medium tracking-tight" style={{ color: '#0a0a0a' }}>Ummed</span>
          <div className="flex-1" />
          <button onClick={() => { setHistoryBackView('landing'); setView('history'); }}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold"
            style={{ border: '1px solid rgba(0,0,0,0.1)', color: '#18181b', background: 'transparent' }}>
            <HistoryIcon size={14} />
            {lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы'}
          </button>
          <button onClick={() => setLang(l => l === 'uz' ? 'ru' : 'uz')}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors"
            style={{ border: '1px solid rgba(0,0,0,0.1)', color: '#18181b', background: 'transparent', letterSpacing: '0.05em' }}>
            {lang === 'uz' ? 'RU' : 'UZ'}
          </button>
          {cartCount2 > 0 && (
            <button onClick={() => setView('cart')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-bold text-white ml-1 transition-transform active:scale-95"
              style={{ background: '#E8491D' }}>
              <ShoppingCart size={14} />
              <span>{cartCount2}</span>
            </button>
          )}
        </header>

        {/* ── Main ── */}
        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-16 grid lg:grid-cols-[1.05fr_0.95fr] gap-12 lg:gap-16 items-center">

          {/* Left: content */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
            {/* Section label */}
            <div className="flex items-center gap-2.5 mb-7 anim-fade-up" style={{ animationDelay: '40ms' }}>
              <span className="inline-block w-1.5 h-1.5 flex-shrink-0" style={{ background: '#E8491D' }} />
              <span className="text-[11px] font-medium tracking-widest uppercase" style={{ color: '#18181b', letterSpacing: '0.16em' }}>
                {lang === 'uz' ? 'Online Buyurtma' : 'Онлайн Заказ'}
              </span>
            </div>

            {/* Title */}
            <h1 className="font-medium mb-5 leading-[1.1] tracking-tight anim-fade-up"
              style={{ fontSize: 'clamp(30px,4.2vw,48px)', color: '#0a0a0a', animationDelay: '120ms' }}>
              {lang === 'uz'
                ? <>Buyurtma berish uchun<br />mahsulotlar ro&apos;yxati</>
                : <>Список товаров<br />для заказа</>}
            </h1>

            {/* Description */}
            <p className="mb-9 leading-relaxed max-w-md anim-fade-up"
              style={{ fontSize: 16, color: '#7c7c80', animationDelay: '200ms' }}>
              {lang === 'uz'
                ? "Buyurtmani oson va qulay usulda bering — operatorimiz siz bilan tez orada bog'lanadi."
                : 'Оформите заказ быстро и удобно — наш оператор свяжется с вами в ближайшее время.'}
            </p>

            {/* Features */}
            <div className="w-full flex flex-col gap-2.5 mb-9">
              {features.map(({ Icon, label, bg }, i) => (
                <div key={i}
                  className="flex items-center gap-3.5 px-4 py-3.5 rounded-xl anim-fade-up"
                  style={{ border: '1px solid rgba(0,0,0,0.06)', background: '#fafafa', animationDelay: `${260 + i * 80}ms` }}>
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: bg }}>
                    <Icon size={17} color="#fff" strokeWidth={2.2} />
                  </div>
                  <span className="text-[14px] font-medium" style={{ color: '#18181b' }}>{label}</span>
                </div>
              ))}
            </div>

            {/* CTA */}
            <div className="w-full anim-fade-up" style={{ animationDelay: '500ms' }}>
              {/* Ikki narx turi: mijoz qaysi birini bossa, katalog shu narxlarda ochiladi */}
              <div ref={priceCtaRef} className={`grid ${lockedPriceMode ? 'grid-cols-1' : 'grid-cols-2'} gap-3`}
                onAnimationEnd={e => { if (e.target === e.currentTarget) e.currentTarget.classList.remove('cta-attention'); }}>
                {([
                  { mode: 'full' as PriceMode, label: lang === 'uz' ? "100% to'lov" : 'Оплата 100%', note: lang === 'uz' ? "to'liq to'lov" : 'полная оплата', color: '#E8491D', shadow: 'rgba(232,73,29,0.55)' },
                  { mode: 'installment' as PriceMode, label: lang === 'uz' ? "Muddatli to'lov" : 'Рассрочка', note: lang === 'uz' ? '25% oldindan, qolgani 1 oyda' : '25% сразу, остаток за 1 мес.', color: '#3DB851', shadow: 'rgba(61,184,81,0.55)' },
                  { mode: 'retail' as PriceMode, label: lang === 'uz' ? 'Katalogni ochish' : 'Открыть каталог', note: '', color: '#E8491D', shadow: 'rgba(232,73,29,0.55)' },
                ]).filter(o => lockedPriceMode ? o.mode === lockedPriceMode : o.mode !== 'retail').map(o => (
                  <button key={o.mode}
                    onClick={() => openCatalogWith(o.mode)}
                    className="cta-shine group w-full flex flex-col items-center justify-center py-3.5 rounded-xl text-white transition-all duration-200 active:scale-[0.98]"
                    style={{ background: o.color, letterSpacing: '-0.01em', boxShadow: `0 10px 30px -8px ${o.shadow}` }}>
                    <span className="flex items-center gap-1.5 font-bold text-[15px]">
                      {o.label}
                      <ChevronRight size={17} className="cta-nudge transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                    {o.note && <span className="text-[11px] font-medium text-white/85">{o.note}</span>}
                  </button>
                ))}
              </div>

              {!lockedPriceMode && <p className="text-center mt-4 text-[12px]" style={{ color: '#a3a3a8' }}>
                {lang === 'uz' ? "Narx turini tanlang — katalog shu narxlarda ochiladi" : 'Выберите тип цены — каталог откроется с этими ценами'}
              </p>}
              <button onClick={() => { setHistoryBackView('landing'); setView('history'); }}
                className="sm:hidden w-full mt-3 py-3 rounded-xl text-[14px] font-semibold"
                style={{ border: '1px solid rgba(0,0,0,0.1)', color: '#18181b', background: 'transparent' }}>
                {lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы'}
              </button>
            </div>
          </div>

          {/* Right: decorative order-card mockup (desktop only) */}
          <div className="hidden lg:flex relative justify-center items-center h-full min-h-[420px]">
            {/* Back card for depth */}
            <div className="absolute w-[320px] h-[380px] rounded-3xl anim-fade-in"
              style={{ background: '#FFF3EC', transform: 'rotate(-7deg) translateY(10px)', animationDelay: '300ms' }} />

            {/* Main order card */}
            <div className="relative w-[320px] rounded-3xl bg-white p-6 anim-fade-in"
              style={{ boxShadow: '0 30px 60px -20px rgba(10,10,10,0.25)', transform: 'rotate(3deg)', animationDelay: '420ms' }}>
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#a3a3a8', letterSpacing: '0.1em' }}>
                    {lang === 'uz' ? 'Buyurtma' : 'Заказ'}
                  </p>
                  <p className="text-[15px] font-extrabold" style={{ color: '#0a0a0a' }}>№ 0234</p>
                </div>
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(61,184,81,0.12)' }}>
                  <CheckCircle size={19} color="#3DB851" />
                </div>
              </div>

              <div className="flex flex-col gap-3.5 mb-5">
                {mockItems.map((it, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: it.bg }}>
                      <Package size={15} color="#E8491D" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12.5px] font-semibold truncate" style={{ color: '#18181b' }}>{it.name}</p>
                    </div>
                    <span className="text-[12px] font-bold flex-shrink-0" style={{ color: '#a3a3a8' }}>×{it.qty}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4 flex items-center justify-between" style={{ borderTop: '1px dashed rgba(0,0,0,0.1)' }}>
                <span className="text-[13px] font-semibold" style={{ color: '#7c7c80' }}>{lang === 'uz' ? 'Jami' : 'Итого'}</span>
                <span className="text-[19px] font-extrabold" style={{ color: '#E8491D' }}>2 380 000 <span className="text-[12px] font-medium" style={{ color: '#a3a3a8' }}>{lang === 'uz' ? "so'm" : 'сум'}</span></span>
              </div>
            </div>

          </div>
        </main>
      </div>
    );
  }

  // Tarixdagi buyurtmani savatga qaytarish: narxlar katalogdan yangilanadi, sonini savatda o'zgartirsa bo'ladi
  function repeatOrder(o: HistoryOrder) {
    const next: Record<string, CartItem> = {};
    for (const it of o.items) {
      if (it.product?.id) next[it.product.id] = { product: it.product, quantity: it.quantity };
    }
    if (!Object.keys(next).length) return;
    setCart(next);
    if (o.customer) {
      setFormName(o.customer.name); setFormCompany(o.customer.company);
      setFormPhone(o.customer.phone); setFormAddress(o.customer.address);
    }
    openCatalog();
    setView('cart');
  }

  // ─── CATALOG VIEW ─────────────────────────────────────────────────────────

  if (view === 'catalog') {
    const displayCatName = selectedCatName || t.allCategories;
    const onboardingCopy: Record<OnboardingStep, { title: string; body: string; align: 'left' | 'center' | 'right' }> = {
      category: { title: t.onboardingCategoryTitle, body: t.onboardingCategoryHint, align: 'left' },
      display: { title: t.onboardingViewTitle, body: t.onboardingViewHint, align: 'right' },
      language: { title: t.onboardingLangTitle, body: t.onboardingLangHint, align: 'right' },
    };
    const activeOnboarding = showOnboarding && !mobileCatOpen && !!priceMode;
    const activeOnboardingIndex = onboardingSteps.indexOf(onboardingStep) + 1;
    const renderOnboardingBubble = (step: OnboardingStep) => {
      if (!activeOnboarding || onboardingStep !== step) return null;
      const copy = onboardingCopy[step];
      const isLast = activeOnboardingIndex === onboardingSteps.length;
      const alignClass = copy.align === 'right'
        ? 'right-0'
        : copy.align === 'center'
          ? 'left-1/2 -translate-x-1/2'
          : 'left-0';
      const arrowClass = copy.align === 'right'
        ? 'right-5'
        : copy.align === 'center'
          ? 'left-1/2 -translate-x-1/2'
          : 'left-5';

      return (
        <div className={`absolute top-full mt-3 z-[80] w-[min(78vw,280px)] rounded-2xl p-3.5 text-white anim-fade-in ${alignClass}`}
          style={{ background: '#18181b', boxShadow: '0 18px 45px -14px rgba(0,0,0,0.65)' }}>
          <div className={`absolute -top-1.5 h-3 w-3 rotate-45 ${arrowClass}`} style={{ background: '#18181b' }} />
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFB199' }}>
                {activeOnboardingIndex}/{onboardingSteps.length}
              </div>
              <h3 className="text-[14px] font-extrabold leading-tight">{copy.title}</h3>
            </div>
            <button onClick={dismissOnboarding} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10" aria-label={t.close}>
              <X size={15} />
            </button>
          </div>
          <p className="mb-3 text-[12px] leading-relaxed text-white/82">{copy.body}</p>
          <button
            onClick={nextOnboardingStep}
            className="w-full rounded-xl py-2 text-[12px] font-extrabold transition-transform active:scale-[0.98]"
            style={{ background: '#FF6B35', color: '#fff' }}>
            {isLast ? t.onboardingGotIt : t.onboardingNext}
          </button>
        </div>
      );
    };
    const renderDesktopCategoryBubble = () => {
      if (!activeOnboarding || onboardingStep !== 'category') return null;

      return (
        <div
          className="hidden lg:block fixed top-[174px] z-[80] w-[280px] rounded-2xl p-3.5 text-white anim-fade-in"
          style={{
            left: 'calc(max(16px, calc(50vw - 512px)) + 244px)',
            background: '#18181b',
            boxShadow: '0 18px 45px -14px rgba(0,0,0,0.65)',
          }}>
          <div className="absolute left-[-6px] top-5 h-3 w-3 rotate-45" style={{ background: '#18181b' }} />
          <div className="mb-2 flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: '#FFB199' }}>
                {activeOnboardingIndex}/{onboardingSteps.length}
              </div>
              <h3 className="text-[14px] font-extrabold leading-tight">{t.onboardingCategoryTitle}</h3>
            </div>
            <button onClick={dismissOnboarding} className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10" aria-label={t.close}>
              <X size={15} />
            </button>
          </div>
          <p className="mb-3 text-[12px] leading-relaxed text-white/82">{t.onboardingCategoryHint}</p>
          <button
            onClick={nextOnboardingStep}
            className="w-full rounded-xl py-2 text-[12px] font-extrabold transition-transform active:scale-[0.98]"
            style={{ background: '#FF6B35', color: '#fff' }}>
            {t.onboardingNext}
          </button>
        </div>
      );
    };

    return (
      <div className="min-h-screen" style={{ background: '#FAFAFA' }}>
        {renderPriceChooser()}
        {lightboxProduct && (
          <Lightbox product={lightboxProduct} onClose={() => setLightboxProduct(null)} />
        )}
        {renderDesktopCategoryBubble()}
        {activeOnboarding && (
          <div
            className="fixed inset-0 z-[45] bg-black/30 backdrop-blur-[2px]"
            onClick={dismissOnboarding}
          />
        )}

        {/* Mobile category drawer */}
        {mobileCatOpen && (
          <>
            <div className="lg:hidden fixed inset-0 z-[55] bg-black/40 touch-none" onClick={() => setMobileCatOpen(false)} />
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-[55] rounded-t-3xl bg-white"
              style={{ boxShadow: '0 -8px 40px rgba(0,0,0,0.15)' }}>
              <div className="flex items-center justify-between px-5 py-4 touch-none"
                style={{ borderBottom: '1px solid #F0F0F0' }}>
                <span className="text-[15px] font-bold text-gray-900">{t.categories}</span>
                <button onClick={() => setMobileCatOpen(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-full"
                  style={{ background: '#F5F5F5' }}>
                  <X size={16} color="#666" />
                </button>
              </div>
              <div className="overflow-y-auto overscroll-contain pb-8" style={{ maxHeight: '60vh' }}>
                {/* All products */}
                <button
                  onClick={() => { setSelectedCat(null); setMobileCatOpen(false); }}
                  className="flex items-center justify-between w-full px-5 py-3.5 text-left"
                  style={{ borderBottom: '1px solid #F8F8F8', color: !selectedCat ? '#FF6B35' : '#374151', fontWeight: !selectedCat ? 700 : 500, fontSize: 14 }}>
                  {t.allCategories}
                  {!selectedCat && <ChevronRight size={16} color="#FF6B35" />}
                </button>
                {/* TOP 50 mahsulotlar */}
                <button
                  onClick={() => { setSelectedCat(TOP50_CAT_ID); setMobileCatOpen(false); }}
                  className="flex items-center justify-between w-full px-5 py-3.5 text-left"
                  style={{ borderBottom: '1px solid #F8F8F8', color: selectedCat === TOP50_CAT_ID ? '#2563EB' : '#374151', fontWeight: selectedCat === TOP50_CAT_ID ? 700 : 500, fontSize: 14 }}>
                  <span className="flex items-center gap-1.5"><Trophy size={14} />{t.top50Cat}</span>
                  {selectedCat === TOP50_CAT_ID && <ChevronRight size={16} color="#2563EB" />}
                </button>
                {/* Ummed mahsulotlari */}
                <button
                  onClick={() => { setSelectedCat(UMMED_CAT_ID); setMobileCatOpen(false); }}
                  className="flex items-center justify-between w-full px-5 py-3.5 text-left"
                  style={{ borderBottom: '1px solid #F8F8F8', color: selectedCat === UMMED_CAT_ID ? '#FF6B35' : '#374151', fontWeight: selectedCat === UMMED_CAT_ID ? 700 : 500, fontSize: 14 }}>
                  {t.ummedCat}
                  {selectedCat === UMMED_CAT_ID && <ChevronRight size={16} color="#FF6B35" />}
                </button>
                {categories.map(c => {
                  const isParentActive = selectedCat === c.id;
                  const isChildActive = c.children.some(ch => ch.id === selectedCat);
                  return (
                    <div key={c.id}>
                      <button
                        onClick={() => { setSelectedCat(c.id); setMobileCatOpen(false); }}
                        className="flex items-center justify-between w-full px-5 py-3 text-left"
                        style={{ borderBottom: '1px solid #F8F8F8', color: isParentActive ? '#FF6B35' : '#374151', fontWeight: isParentActive || isChildActive ? 700 : 500, fontSize: 14 }}>
                        {c.name}
                        {isParentActive && <ChevronRight size={16} color="#FF6B35" />}
                      </button>
                      {/* Subcategories */}
                      {c.children.map(ch => (
                        <button key={ch.id}
                          onClick={() => { setSelectedCat(ch.id); setMobileCatOpen(false); }}
                          className="flex items-center justify-between w-full pl-9 pr-5 py-2.5 text-left"
                          style={{ borderBottom: '1px solid #F8F8F8', color: selectedCat === ch.id ? '#FF6B35' : '#6B7280', fontWeight: selectedCat === ch.id ? 700 : 400, fontSize: 13 }}>
                          {ch.name}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Header */}
        <header className="sticky top-0 bg-white"
          style={{ borderBottom: '1px solid #EBEBEB', boxShadow: '0 1px 6px rgba(0,0,0,0.05)', zIndex: activeOnboarding ? 60 : 40 }}>
          <div className="flex items-center gap-1.5 sm:gap-3 px-2.5 sm:px-4 h-14 max-w-5xl mx-auto">
            <button type="button" aria-label={t.allCategories}
              onClick={() => { setSelectedCat(null); setSearch(''); window.scrollTo({ top: 0 }); }}
              className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
              <img src="/logo.webp" alt="Logo" className="flex-shrink-0" style={{ width: 32, height: 32, objectFit: 'contain' }} />
              <span className="hidden sm:inline font-bold text-gray-900 text-[15px] whitespace-nowrap flex-shrink-0">{t.storeName}</span>
            </button>
            <span className="flex-shrink-0 px-1.5 py-0.5 rounded-md text-white text-[9px] font-bold whitespace-nowrap"
              style={{ background: '#2563EB' }}>
              TEST
            </span>

            {/* Mobile: category button */}
            <div className={`relative lg:hidden ${activeOnboarding && onboardingStep === 'category' ? 'z-[70]' : ''}`}>
              <button
                onClick={() => { setMobileCatOpen(true); if (activeOnboarding) nextOnboardingStep(); }}
                className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-semibold ml-0.5 min-w-0"
                style={{
                  background: '#F5F5F5',
                  color: !selectedCat ? '#666' : (selectedCat === TOP50_CAT_ID ? '#2563EB' : '#FF6B35'),
                  border: !selectedCat ? '1px solid #E0E0E0' : `1px solid ${selectedCat === TOP50_CAT_ID ? 'rgba(37,99,235,0.3)' : 'rgba(255,107,53,0.3)'}`,
                  boxShadow: activeOnboarding && onboardingStep === 'category' ? '0 0 0 4px rgba(255,255,255,0.9), 0 16px 38px rgba(0,0,0,0.24)' : undefined,
                }}>
                <Menu size={12} className="flex-shrink-0" />
                <span className="max-w-[64px] truncate">{displayCatName}</span>
                <ChevronDown size={12} className="flex-shrink-0" />
              </button>
              {renderOnboardingBubble('category')}
            </div>

            <div className="flex-1" />

            <button onClick={() => { setHistoryBackView('catalog'); setView('history'); }}
              className="h-8 min-w-8 sm:px-2.5 sm:gap-1.5 text-[12px] font-semibold rounded-xl flex items-center justify-center border mr-1 flex-shrink-0"
              style={{ borderColor: '#E5E5E5', background: '#fff', color: '#666' }}
              title={lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы'}
              aria-label={lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы'}>
              <HistoryIcon size={15} />
              <span className="hidden sm:inline">{lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы'}</span>
            </button>
            {cartCount > 0 && (
              <button onClick={() => setView('cart')}
                className="relative flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold text-[13px] text-white flex-shrink-0"
                style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                <ShoppingCart size={15} className="flex-shrink-0" />
                <span>{cartCount > 99 ? '99+' : cartCount}</span>
              </button>
            )}
            {/* View toggle */}
            <div className={`relative flex-shrink-0 ${activeOnboarding && onboardingStep === 'display' ? 'z-[70]' : ''}`}>
              <button
                onClick={() => {
                  setDisplayMode(m => {
                    const next = m === 'list' ? 'grid' : 'list';
                    localStorage.setItem('order-display-mode', next);
                    return next;
                  });
                  if (activeOnboarding) nextOnboardingStep();
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center border ml-1 flex-shrink-0"
                style={{
                  borderColor: '#E5E5E5',
                  background: displayMode === 'grid' ? '#FFF0EB' : '#fff',
                  color: displayMode === 'grid' ? '#FF6B35' : '#666',
                  boxShadow: activeOnboarding && onboardingStep === 'display' ? '0 0 0 4px rgba(255,255,255,0.9), 0 16px 38px rgba(0,0,0,0.24)' : undefined,
                }}
                title={displayMode === 'list' ? 'Galereya ko\'rinish' : 'Ro\'yat ko\'rinish'}
                aria-label={displayMode === 'list' ? 'Galereya ko\'rinish' : 'Ro\'yat ko\'rinish'}>
                {displayMode === 'list' ? <LayoutGrid size={15} /> : <LayoutList size={15} />}
              </button>
              {renderOnboardingBubble('display')}
            </div>

            {priceMode && (
              <button onClick={() => { if (!lockedPriceMode) setPriceChooserOpen(true); }}
                className="px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ml-1 flex-shrink-0 whitespace-nowrap"
                style={{
                  borderColor: priceMode === 'installment' ? '#3DB851' : '#E8491D',
                  color: priceMode === 'installment' ? '#3DB851' : '#E8491D',
                  background: '#fff',
                }}
                title={lang === 'uz' ? 'Narx turini almashtirish' : 'Сменить тип цены'}>
                {priceMode === 'installment' ? (lang === 'uz' ? 'Muddatli' : 'Рассрочка') : priceMode === 'retail' ? (lang === 'uz' ? 'Chakana' : 'Розница') : '100%'}
              </button>
            )}
            <div className={`relative flex-shrink-0 ${activeOnboarding && onboardingStep === 'language' ? 'z-[70]' : ''}`}>
              <button onClick={() => { setLang(l => l === 'uz' ? 'ru' : 'uz'); if (activeOnboarding) nextOnboardingStep(); }}
                className="px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ml-1"
                style={{
                  borderColor: '#E5E5E5',
                  color: '#666',
                  background: '#fff',
                  boxShadow: activeOnboarding && onboardingStep === 'language' ? '0 0 0 4px rgba(255,255,255,0.9), 0 16px 38px rgba(0,0,0,0.24)' : undefined,
                }}>
                {lang === 'uz' ? 'RU' : 'UZ'}
              </button>
              {renderOnboardingBubble('language')}
            </div>
          </div>

          {/* Search bar */}
          <div className="px-4 pb-2 max-w-5xl mx-auto">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder={t.search}
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-9 py-2 rounded-xl text-[13px] font-medium outline-none"
                style={{ background: '#F5F5F5', border: '1px solid #EBEBEB' }}
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2">
                  <X size={13} color="#999" />
                </button>
              )}
              {(search || selectedCat) && (
                <button
                  onClick={copyShareLink}
                  className="absolute top-1/2 -translate-y-1/2"
                  style={{ right: search ? 30 : 12 }}
                  title={t.shareLinkTitle}
                  aria-label={t.shareLinkTitle}>
                  {linkCopied ? <Check size={14} color="#3DB851" /> : <Link2 size={14} color="#999" />}
                </button>
              )}
            </div>
            {/* Product count */}
            {!loading && !loadError && (
              <div className="mt-1.5 px-1 text-[12px]" style={{ color: '#9a9a9a' }}>
                {search || selectedCat ? (
                  <span>{filteredProducts.filter(p => p.stock > 0).length} {lang === 'uz' ? 'ta mavjud mahsulot topildi' : 'доступных товаров найдено'}</span>
                ) : (
                  <span>{lang === 'uz' ? `Mavjud: ${products.filter(p => p.stock > 0).length} xil mahsulot` : `Доступно: ${products.filter(p => p.stock > 0).length} наименований`}</span>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Body: sidebar + product list */}
        <div className="max-w-5xl mx-auto flex">
          {/* Desktop sidebar */}
          <aside className={`hidden lg:block w-56 flex-shrink-0 sticky top-[106px] self-start relative ${activeOnboarding && onboardingStep === 'category' ? 'z-[70]' : ''}`}
            style={{ height: 'calc(100vh - 106px)', overflowY: 'auto', padding: '8px 0 8px 8px' }}>
            {/* All products */}
            <button
              onClick={() => setSelectedCat(null)}
              className="flex items-center w-full px-3 py-2.5 text-left text-[13px] rounded-xl transition-all mb-0.5"
              style={{
                color: !selectedCat ? '#FF6B35' : '#555',
                fontWeight: !selectedCat ? 700 : 500,
                background: !selectedCat ? 'rgba(255,107,53,0.08)' : 'transparent',
                boxShadow: activeOnboarding && onboardingStep === 'category' ? '0 0 0 4px rgba(255,255,255,0.9), 0 16px 38px rgba(0,0,0,0.18)' : undefined,
              }}>
              {t.allCategories}
            </button>

            {/* TOP 50 mahsulotlar */}
            <button
              onClick={() => setSelectedCat(TOP50_CAT_ID)}
              className="flex items-center gap-1.5 w-full px-3 py-2.5 text-left text-[13px] rounded-xl transition-all mb-0.5"
              style={{
                color: selectedCat === TOP50_CAT_ID ? '#2563EB' : '#555',
                fontWeight: selectedCat === TOP50_CAT_ID ? 700 : 500,
                background: selectedCat === TOP50_CAT_ID ? 'rgba(37,99,235,0.08)' : 'transparent',
              }}>
              <Trophy size={13} />
              {t.top50Cat}
            </button>

            {/* Ummed mahsulotlari */}
            <button
              onClick={() => setSelectedCat(UMMED_CAT_ID)}
              className="flex items-center w-full px-3 py-2.5 text-left text-[13px] rounded-xl transition-all mb-0.5"
              style={{
                color: selectedCat === UMMED_CAT_ID ? '#FF6B35' : '#555',
                fontWeight: selectedCat === UMMED_CAT_ID ? 700 : 500,
                background: selectedCat === UMMED_CAT_ID ? 'rgba(255,107,53,0.08)' : 'transparent',
              }}>
              {t.ummedCat}
            </button>

            {categories.map(c => {
              const isParentActive = selectedCat === c.id;
              const isChildActive = c.children.some(ch => ch.id === selectedCat);
              const isExpanded = isParentActive || isChildActive;
              return (
                <div key={c.id}>
                  <button
                    onClick={() => setSelectedCat(c.id)}
                    className="flex items-center w-full px-3 py-2.5 text-left text-[13px] rounded-xl transition-all mb-0.5"
                    style={{
                      color: isParentActive ? '#FF6B35' : isChildActive ? '#FF8C5A' : '#555',
                      fontWeight: isParentActive || isChildActive ? 700 : 500,
                      background: isParentActive ? 'rgba(255,107,53,0.08)' : 'transparent',
                    }}>
                    {c.children.length > 0 && (
                      <ChevronRight size={12}
                        style={{
                          marginRight: 4, flexShrink: 0,
                          transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                          transition: 'transform 0.15s',
                          color: isParentActive || isChildActive ? '#FF6B35' : '#aaa',
                        }} />
                    )}
                    {c.name}
                  </button>
                  {/* Subcategories - show when parent is active or a child is selected */}
                  {isExpanded && c.children.map(ch => {
                    const childActive = selectedCat === ch.id;
                    return (
                      <button key={ch.id}
                        onClick={() => setSelectedCat(ch.id)}
                        className="flex items-center w-full pl-7 pr-3 py-2 text-left text-[12px] rounded-xl transition-all mb-0.5"
                        style={{
                          color: childActive ? '#FF6B35' : '#777',
                          fontWeight: childActive ? 700 : 400,
                          background: childActive ? 'rgba(255,107,53,0.08)' : 'transparent',
                        }}>
                        {ch.name}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </aside>

          {/* Product list / grid */}
          <div className="flex-1 min-w-0 min-h-0 pb-32">

            {/* Category title */}
            {selectedCat && (
              <div className="px-4 py-3 bg-white lg:mx-4 lg:mt-3 lg:rounded-t-2xl" style={{ borderBottom: '1px solid #F0F0F0' }}>
                <h2 className="text-[14px] font-bold text-gray-900">{displayCatName}</h2>
              </div>
            )}

            {loading && <CatalogLoader lang={lang} />}

            {loadError && (
              <div className="flex flex-col items-center py-16 gap-4 px-6">
                <p className="text-[13px] text-red-500 text-center">{t.loadError}</p>
                <button onClick={() => loadCatalog(priceTypeIdFor(priceMode || 'full'))}
                  className="px-5 py-2.5 rounded-xl text-[13px] font-bold text-white"
                  style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                  {t.retry}
                </button>
              </div>
            )}

            {!loading && !loadError && filteredProducts.length === 0 && (
              <div className="flex flex-col items-center py-20 gap-3">
                <Package size={40} color="#D1D5DB" />
                <p className="text-[13px] text-gray-400">{t.noProducts}</p>
              </div>
            )}

            {/* AKSIYA BANNERI — "Barcha mahsulotlar"da, qidiruvsiz, 4 ta karta qatori kengligida */}
            {!loading && !loadError && !selectedCat && !search && (
              <div className="px-3 lg:px-4 pt-3 lg:mx-4">
                <PromoBanner product={promoProduct} onOpenCategory={id => { setSelectedCat(id); window.scrollTo({ top: 0 }); }} />
              </div>
            )}

            {/* LIST MODE */}
            {!loading && !loadError && displayMode === 'list' && (
              <div className="bg-white lg:mx-4 lg:mb-3 lg:rounded-b-2xl overflow-hidden"
                style={{ borderTop: selectedCat ? 'none' : '1px solid #F0F0F0' }}>
                {visibleProducts.map(p => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    cartQty={cart[p.id]?.quantity || 0}
                    onAdd={() => addToCart(p)}
                    onQtyChange={qty => setQty(p.id, qty)}
                    onImageClick={() => setLightboxProduct(p)}
                    lang={lang}
                    isTop50={top50DisplaySet.has(p.id)}
                    isNewArrival={isNewArrivalProduct(p)}
                    showZeroPrice={lockedPriceMode === 'retail'}
                  />
                ))}
              </div>
            )}

            {/* GRID MODE */}
            {!loading && !loadError && displayMode === 'grid' && (
              <div className="px-3 lg:px-4 pt-3 lg:mx-4 lg:mb-3">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {visibleProducts.map(p => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      cartQty={cart[p.id]?.quantity || 0}
                      onAdd={() => addToCart(p)}
                      onQtyChange={qty => setQty(p.id, qty)}
                      onImageClick={() => setLightboxProduct(p)}
                      lang={lang}
                      isTop50={top50DisplaySet.has(p.id)}
                      isNewArrival={isNewArrivalProduct(p)}
                      showZeroPrice={lockedPriceMode === 'retail'}
                    />
                  ))}
                </div>
              </div>
            )}

            {!loading && !loadError && visibleProducts.length < filteredProducts.length && (
              <div ref={loadMoreRef} className="px-4 py-5 flex justify-center">
                <button
                  onClick={() => setVisibleCount(c => c + PRODUCT_LIMIT_STEP)}
                  className="px-5 py-2.5 rounded-xl text-[13px] font-bold"
                  style={{ background: '#FFF0EB', color: '#FF6B35', border: '1px solid #FFD5C5' }}>
                  {t.showMore} ({visibleProducts.length}/{filteredProducts.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky cart bar */}
        {cartCount > 0 && (
          <div className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-4 pt-2"
            style={{ background: 'linear-gradient(to top, white 60%, transparent)' }}>
            {(() => {
              const freePct = Math.min(cartTotal / FREE_DELIVERY_THRESHOLD, 1);
              const freeDone = freePct >= 1;
              const left = fmtPrice(FREE_DELIVERY_THRESHOLD - cartTotal);
              const msg = freeDone ? t.barFreeDone : freePct >= 0.75
                ? <>{t.barFreeAlmost[0]}<b>{left}</b>{t.barFreeAlmost[1]}</>
                : <>{t.barFreeNeed[0]}<b>{left}</b>{t.barFreeNeed[1]}</>;
              return (
                <button
                  ref={cartBarRef}
                  onClick={() => setView('cart')}
                  className="cart-bar relative overflow-hidden w-full max-w-5xl mx-auto block rounded-2xl text-white font-bold text-[14px]"
                  style={{ background: 'linear-gradient(135deg,#B8400F,#9A3412)', boxShadow: `0 8px 24px ${freeDone ? 'rgba(61,184,81,0.4)' : 'rgba(255,107,53,0.4)'}` }}>
                  {/* Suyuqlik: 2 mln so'mga qarab chapdan o'ngga to'lib boradi */}
                  <span aria-hidden className={`cart-fill ${freeDone ? 'cart-fill-done' : ''}`} style={{ width: `${freePct * 100}%` }}>
                    {!freeDone && freePct > 0 && <span className="cart-fill-wave" />}
                    <span className="cart-fill-shine" />
                  </span>
                  <span className="relative flex flex-col gap-1 px-5 py-3 text-left">
                    <span className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <ShoppingCart size={17} />
                        <span>{cartCount} {t.items}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span>{fmtPrice(cartTotal)}</span>
                        <span className="text-[11px] opacity-80">{t.sum}</span>
                        <ChevronRight size={16} />
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11.5px] font-medium min-w-0" style={{ opacity: 0.95 }}>
                      <Truck size={13} className="flex-shrink-0" />
                      <span className="truncate">{msg}</span>
                    </span>
                  </span>
                </button>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // ─── CART VIEW ────────────────────────────────────────────────────────────

  if (view === 'history') {
    return (
      <div className="min-h-screen bg-white">
        <header className="sticky top-0 z-40 bg-white"
          style={{ borderBottom: '1px solid #EBEBEB', boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
          <div className="flex items-center gap-3 px-4 h-14 max-w-2xl mx-auto">
            <button onClick={() => { if (historyDetail !== null) setHistoryDetail(null); else setView(historyBackView); }}
              className="w-8 h-8 flex items-center justify-center rounded-full"
              style={{ background: '#F5F5F5' }}>
              <ChevronLeft size={18} color="#333" />
            </button>
            <span className="font-bold text-gray-900 text-[15px] flex-1">
              {historyDetail !== null && orderHistory[historyDetail]
                ? `${lang === 'uz' ? 'Buyurtma' : 'Заказ'} ${orderHistory[historyDetail].name || ''}`
                : (lang === 'uz' ? 'Buyurtmalarim' : 'Мои заказы')}
            </span>
            <button onClick={() => setLang(l => l === 'uz' ? 'ru' : 'uz')}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border"
              style={{ borderColor: '#E5E5E5', color: '#666' }}>
              {lang === 'uz' ? 'RU' : 'UZ'}
            </button>
          </div>
        </header>
        <div className="max-w-2xl mx-auto px-4 py-4 flex flex-col gap-3">
          {orderHistory.length === 0 && (
            <div className="flex flex-col items-center py-20 gap-4">
              <HistoryIcon size={48} color="#D1D5DB" />
              <p className="text-[15px] font-bold text-gray-700">
                {lang === 'uz' ? 'Buyurtmalaringiz tarixi mavjud emas' : 'История ваших заказов отсутствует'}
              </p>
              <button onClick={openCatalog}
                className="mt-2 px-6 py-3 rounded-2xl text-[14px] font-bold text-white"
                style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                {lang === 'uz' ? 'Buyurtma berish' : 'Сделать заказ'}
              </button>
            </div>
          )}
          {historyDetail === null && orderHistory.map((o, idx) => (
            <button key={idx} onClick={() => setHistoryDetail(idx)}
              className="w-full text-left rounded-2xl p-4 flex items-center gap-3" style={{ border: '1px solid #EBEBEB' }}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[14px] font-bold text-orange-500">{o.name || '—'}</span>
                  <span className="text-[12px] text-gray-400">{new Date(o.date).toLocaleDateString('ru-RU')}</span>
                </div>
                <p className="text-[12px] text-gray-500 truncate mb-1">
                  {o.items.map(it => it.name).join(', ')}
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-gray-500">{o.items.length} {t.items}</span>
                  <span className="text-[14px] font-bold text-gray-900">{fmtPrice(o.total)} {t.sum}</span>
                </div>
              </div>
              <ChevronRight size={16} color="#9CA3AF" className="flex-shrink-0" />
            </button>
          ))}
          {historyDetail !== null && orderHistory[historyDetail] && (() => {
            const o = orderHistory[historyDetail];
            const canRepeat = o.items.some(it => it.product?.id);
            return (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-500">{new Date(o.date).toLocaleDateString('ru-RU')}</span>
                  <span className="text-[13px] text-gray-500">{o.items.length} {t.items}</span>
                </div>
                <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid #F0F0F0' }}>
                  {o.items.map((it, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid #F8F8F8' }}>
                      <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0" style={{ background: '#F5F5F5' }}>
                        {it.product?.imageHref ? (
                          <img src={miniImg(it.product.imageHref)}
                            alt={it.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Package size={18} color="#D1D5DB" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-semibold text-gray-800 leading-snug"
                          style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as any}>
                          {it.name}
                        </p>
                        {it.product && it.product.price > 0 && (
                          <p className="text-[11px] text-gray-400 mt-0.5">{fmtPrice(it.product.price)} {t.sum} × {it.quantity}</p>
                        )}
                      </div>
                      <div className="flex-shrink-0 text-right">
                        {it.product && it.product.price > 0 ? (
                          <p className="text-[13px] font-bold text-orange-500">{fmtPrice(it.product.price * it.quantity)} <span className="text-[10px] font-normal text-gray-400">{t.sum}</span></p>
                        ) : (
                          <p className="text-[13px] font-bold text-gray-700">× {it.quantity}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl p-4 flex items-center justify-between"
                  style={{ background: '#FFF8F5', border: '1px solid #FFE5D9' }}>
                  <span className="text-[14px] font-semibold text-gray-700">{t.total}</span>
                  <span className="text-[18px] font-bold text-orange-500">
                    {fmtPrice(o.total)} <span className="text-[12px] text-gray-400 font-normal">{t.sum}</span>
                  </span>
                </div>
                {canRepeat && (
                  <button onClick={() => repeatOrder(o)}
                    className="w-full py-4 rounded-2xl text-[15px] font-bold text-white"
                    style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)', boxShadow: '0 8px 24px rgba(255,107,53,0.35)' }}>
                    {lang === 'uz' ? 'Buyurtmani takrorlash' : 'Повторить заказ'}
                  </button>
                )}
              </>
            );
          })()}
        </div>
      </div>
    );
  }

  if (view === 'cart') {
    return (
      <div className="min-h-screen bg-white">
        <header className="sticky top-0 z-40 bg-white"
          style={{ borderBottom: '1px solid #EBEBEB', boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
          <div className="flex items-center gap-3 px-4 h-14 max-w-2xl mx-auto">
            <button onClick={() => setView('catalog')}
              className="w-8 h-8 flex items-center justify-center rounded-full"
              style={{ background: '#F5F5F5' }}>
              <ChevronLeft size={18} color="#333" />
            </button>
            <span className="font-bold text-gray-900 text-[15px] flex-1">{t.cart}</span>
            <button onClick={() => setLang(l => l === 'uz' ? 'ru' : 'uz')}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border"
              style={{ borderColor: '#E5E5E5', color: '#666' }}>
              {lang === 'uz' ? 'RU' : 'UZ'}
            </button>
          </div>
        </header>

        <div className="max-w-2xl mx-auto px-4 py-4">
          {cartItems.length === 0 ? (
            <div className="flex flex-col items-center py-20 gap-4">
              <ShoppingCart size={48} color="#D1D5DB" />
              <p className="text-[15px] font-bold text-gray-700">{t.cartEmpty}</p>
              <p className="text-[13px] text-gray-400">{t.cartEmptySub}</p>
              <button onClick={() => setView('catalog')}
                className="mt-2 px-6 py-3 rounded-2xl text-[14px] font-bold text-white"
                style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                {t.backToCatalog}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[13px] text-gray-500 font-medium">{cartCount} {t.items}</span>
                <button onClick={() => setCart({})} className="text-[12px] font-semibold text-red-400 flex items-center gap-1">
                  <Trash2 size={13} />
                  {t.clearCart}
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden mb-6"
                style={{ border: '1px solid #F0F0F0' }}>
                {cartItems.map(({ product: p, quantity }) => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3"
                    style={{ borderBottom: '1px solid #F8F8F8' }}>
                    <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0"
                      style={{ background: '#F5F5F5' }}>
                      {p.imageHref ? (
                        <img src={miniImg(p.imageHref)}
                          alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Package size={18} color="#D1D5DB" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-semibold text-gray-800 leading-snug"
                        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as any}>
                        {p.name}
                      </p>
                      {p.price > 0 && (
                        <p className="text-[12px] font-bold text-orange-500 mt-0.5">
                          {fmtPrice(p.price * quantity)} <span className="text-[10px] font-normal text-gray-400">{t.sum}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button onClick={() => setQty(p.id, quantity - 1)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center"
                        style={{ background: '#FFF0EB', border: '1px solid #FFD5C5' }}>
                        {quantity === 1 ? <Trash2 size={11} color="#FF6B35" /> : <Minus size={11} color="#FF6B35" />}
                      </button>
                      <CartQtyInput value={quantity} onChange={v => setQty(p.id, v)} />
                      <button onClick={() => setQty(p.id, quantity + 1)}
                        className="w-7 h-7 rounded-lg flex items-center justify-center"
                        style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}>
                        <Plus size={11} color="#fff" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {cartTotal > 0 && (
                <div className="rounded-2xl p-4 mb-4"
                  style={{ background: '#FFF8F5', border: '1px solid #FFE5D9' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-gray-700">{t.total}</span>
                    <span className="text-[18px] font-bold text-orange-500">
                      {fmtPrice(cartTotal)} <span className="text-[12px] text-gray-400 font-normal">{t.sum}</span>
                    </span>
                  </div>
                </div>
              )}

              {/* Bepul yetkazib berish holati */}
              <div className="rounded-2xl p-3.5 mb-6 flex items-center gap-3"
                style={{
                  background: cartTotal >= FREE_DELIVERY_THRESHOLD ? '#F0FBF3' : '#F5F8FF',
                  border: `1px solid ${cartTotal >= FREE_DELIVERY_THRESHOLD ? '#CDEFD8' : '#DCE7FF'}`,
                }}>
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: cartTotal >= FREE_DELIVERY_THRESHOLD ? 'rgba(61,184,81,0.15)' : 'rgba(37,99,235,0.12)' }}>
                  <Truck size={17} color={cartTotal >= FREE_DELIVERY_THRESHOLD ? '#3DB851' : '#2563EB'} />
                </div>
                <p className="text-[12.5px] font-medium leading-snug" style={{ color: '#374151' }}>
                  {cartTotal >= FREE_DELIVERY_THRESHOLD
                    ? t.freeDeliveryDone
                    : <>{t.freeDeliveryNeed} <b style={{ color: '#2563EB' }}>{fmtPrice(FREE_DELIVERY_THRESHOLD - cartTotal)} {t.sum}</b> {t.freeDeliveryNeedEnd}</>}
                </p>
              </div>

              <button onClick={() => { if (cartTotal < FREE_DELIVERY_THRESHOLD) setShowDeliveryConfirm(true); else { track('checkout_started', { item_count: cartCount, lang }); setView('checkout'); } }}
                className="w-full py-4 rounded-2xl text-[15px] font-bold text-white"
                style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)', boxShadow: '0 8px 24px rgba(255,107,53,0.35)' }}>
                {t.orderBtn}
              </button>
            </>
          )}
        </div>

        {/* Bepul yetkazib berish chegarasiga yetmasa tasdiqlash oynasi */}
        {showDeliveryConfirm && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-5"
            style={{ background: 'rgba(10,10,10,0.5)' }}
            onClick={() => setShowDeliveryConfirm(false)}>
            <div className="w-full max-w-md rounded-3xl bg-white p-7 flex flex-col items-center text-center" onClick={e => e.stopPropagation()}
              style={{ boxShadow: '0 30px 60px -20px rgba(10,10,10,0.35)' }}>
              <div className="w-11 h-11 rounded-full flex items-center justify-center mb-5"
                style={{ background: 'rgba(37,99,235,0.08)' }}>
                <Truck size={20} color="#2563EB" />
              </div>
              <h3 className="text-[19px] font-extrabold mb-3" style={{ color: '#0a0a0a' }}>
                {t.freeDeliveryConfirmTitle}
              </h3>
              <p className="text-[14px] leading-relaxed mb-7" style={{ color: '#6B7280' }}>
                {(t.freeDeliveryConfirmMsg as string[])[0]}
                <span className="font-bold" style={{ color: '#0a0a0a' }}>
                  {(t.freeDeliveryConfirmMsg as string[])[1]}
                </span>
                {(t.freeDeliveryConfirmMsg as string[])[2]}
              </p>
              <div className="flex flex-col gap-2.5 w-full">
                <button onClick={() => { setShowDeliveryConfirm(false); setView('catalog'); }}
                  className="w-full py-3.5 rounded-xl text-[15px] font-bold text-white transition-transform active:scale-[0.98]"
                  style={{ background: '#2563EB' }}>
                  {t.addMoreBtn}
                </button>
                <button onClick={() => { setShowDeliveryConfirm(false); track('checkout_started', { item_count: cartCount, lang }); setView('checkout'); }}
                  className="w-full py-3.5 rounded-xl text-[15px] font-bold transition-transform active:scale-[0.98]"
                  style={{ background: '#F5F5F5', color: '#374151' }}>
                  {t.continueAnywayBtn}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── CHECKOUT VIEW ────────────────────────────────────────────────────────

  if (view === 'checkout') {
    return (
      <div className="min-h-screen bg-white">
        <header className="sticky top-0 z-40 bg-white"
          style={{ borderBottom: '1px solid #EBEBEB', boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
          <div className="flex items-center gap-3 px-4 h-14 max-w-2xl mx-auto">
            <button onClick={() => setView('cart')}
              className="w-8 h-8 flex items-center justify-center rounded-full"
              style={{ background: '#F5F5F5' }}>
              <ChevronLeft size={18} color="#333" />
            </button>
            <span className="font-bold text-gray-900 text-[15px] flex-1">{t.checkout}</span>
            <button onClick={() => setLang(l => l === 'uz' ? 'ru' : 'uz')}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border"
              style={{ borderColor: '#E5E5E5', color: '#666' }}>
              {lang === 'uz' ? 'RU' : 'UZ'}
            </button>
          </div>
        </header>

        <div className="max-w-2xl mx-auto px-4 py-6 pb-10">
          <div className="space-y-3 mb-6">
            <div>
              <div className="relative">
                <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300" />
                <input type="text" placeholder={t.namePlaceholder} value={formName}
                  onChange={e => { setFormName(e.target.value); setFormErrors(p => ({ ...p, name: '' })); }}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl text-[14px] font-medium outline-none"
                  style={{ border: `2px solid ${formErrors.name ? '#EF4444' : '#F0F0F0'}`, background: '#FAFAFA' }} />
              </div>
              {formErrors.name && <p className="mt-1 ml-1 text-[11px] text-red-500 font-medium">{formErrors.name}</p>}
            </div>
            <div>
              <div className="relative">
                <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300" />
                <input type="text"
                  placeholder={requireCompanyAddress ? (lang === 'uz' ? 'Dorixona nomi *' : 'Название аптеки *') : t.companyPlaceholder}
                  value={formCompany}
                  onChange={e => { setFormCompany(e.target.value); setFormErrors(p => ({ ...p, company: '' })); }}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl text-[14px] font-medium outline-none"
                  style={{ border: `2px solid ${formErrors.company ? '#EF4444' : '#F0F0F0'}`, background: '#FAFAFA' }} />
              </div>
              {formErrors.company && <p className="mt-1 ml-1 text-[11px] text-red-500 font-medium">{formErrors.company}</p>}
            </div>
            <div>
              <div className="relative">
                <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300" />
                <input type="tel" placeholder={t.phonePlaceholder} value={formPhone}
                  onChange={e => { setFormPhone(e.target.value); setFormErrors(p => ({ ...p, phone: '' })); }}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl text-[14px] font-medium outline-none"
                  style={{ border: `2px solid ${formErrors.phone ? '#EF4444' : '#F0F0F0'}`, background: '#FAFAFA' }} />
              </div>
              {formErrors.phone && <p className="mt-1 ml-1 text-[11px] text-red-500 font-medium">{formErrors.phone}</p>}
            </div>
            <div>
              <div className="relative">
                <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300" />
                <input type="text"
                  placeholder={requireCompanyAddress ? (lang === 'uz' ? 'Yetkazib berish manzili *' : 'Адрес доставки *') : t.addressPlaceholder as string}
                  value={formAddress}
                  onChange={e => { setFormAddress(e.target.value); setFormErrors(p => ({ ...p, address: '' })); }}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl text-[14px] font-medium outline-none"
                  style={{ border: `2px solid ${formErrors.address ? '#EF4444' : '#F0F0F0'}`, background: '#FAFAFA' }} />
              </div>
              {formErrors.address && <p className="mt-1 ml-1 text-[11px] text-red-500 font-medium">{formErrors.address}</p>}
            </div>
          </div>

          <button onClick={() => setSummaryOpen(o => !o)}
            className="w-full flex items-center justify-between py-3.5 px-4 rounded-2xl mb-2"
            style={{ background: '#F5F5F5', border: '1px solid #EBEBEB' }}>
            <span className="text-[13px] font-bold text-gray-700">{t.orderSummary}</span>
            <div className="flex items-center gap-2">
              {cartTotal > 0 && (
                <span className="text-[13px] font-bold text-orange-500">{fmtPrice(cartTotal)} {t.sum}</span>
              )}
              {summaryOpen ? <ChevronUp size={15} color="#999" /> : <ChevronDown size={15} color="#999" />}
            </div>
          </button>

          {summaryOpen && (
            <div className="rounded-2xl overflow-hidden mb-4" style={{ border: '1px solid #F0F0F0' }}>
              {cartItems.map(({ product: p, quantity }) => (
                <div key={p.id} className="flex items-center justify-between px-4 py-3"
                  style={{ borderBottom: '1px solid #F8F8F8' }}>
                  <div className="min-w-0 flex-1 mr-3">
                    <p className="text-[12px] font-medium text-gray-700 leading-snug">{p.name}</p>
                    {p.price > 0 && (
                      <p className="text-[11px] text-gray-400 mt-0.5">{quantity} × {fmtPrice(p.price)} {t.sum}</p>
                    )}
                  </div>
                  {p.price > 0 && (
                    <p className="text-[13px] font-bold text-gray-900 flex-shrink-0">{fmtPrice(p.price * quantity)}</p>
                  )}
                </div>
              ))}
              {cartTotal > 0 && (
                <div className="flex items-center justify-between px-4 py-3 font-bold"
                  style={{ background: '#FFF8F5' }}>
                  <span className="text-[13px] text-gray-700">{t.total}</span>
                  <span className="text-[15px] text-orange-500">{fmtPrice(cartTotal)} {t.sum}</span>
                </div>
              )}
            </div>
          )}

          {formErrors.submit && (
            <div className="mb-4 p-3 rounded-xl text-[12px] text-red-600 font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FEE2E2' }}>
              {formErrors.submit}
            </div>
          )}

          <button onClick={handleSubmit} disabled={submitting}
            className="w-full py-4 rounded-2xl text-[15px] font-bold text-white mt-2"
            style={{
              background: submitting ? '#FFA984' : 'linear-gradient(135deg,#FF6B35,#FF4500)',
              boxShadow: '0 8px 24px rgba(255,107,53,0.35)',
            }}>
            {submitting ? t.sending : t.submitBtn}
          </button>
        </div>
      </div>
    );
  }

  // ─── SUCCESS VIEW ─────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6">
      <div className="text-center max-w-sm">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
          style={{ background: 'rgba(16,185,129,0.1)', border: '2px solid rgba(16,185,129,0.2)' }}>
          <CheckCircle size={40} color="#10B981" />
        </div>
        <h2 className="text-[22px] font-bold text-gray-900 mb-2">{t.successTitle}</h2>
        <p className="text-[14px] text-gray-500 mb-4">{t.successMsg}</p>
        {successOrderName && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl mb-8"
            style={{ background: 'rgba(255,107,53,0.08)', border: '1px solid rgba(255,107,53,0.15)' }}>
            <span className="text-[12px] text-gray-500">{t.orderNumber}:</span>
            <span className="text-[13px] font-bold text-orange-500">{successOrderName}</span>
          </div>
        )}
        {/* Rating */}
        <div className="mb-8">
          {ratingSubmitted ? (
            <p className="text-[14px] text-green-600 font-medium">{t.ratingThanks}</p>
          ) : (
            <>
              <p className="text-[13px] text-gray-500 mb-3">{t.ratingTitle}</p>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setRatingHover(star)}
                    onMouseLeave={() => setRatingHover(0)}
                    className="text-[32px] leading-none transition-transform hover:scale-110"
                    aria-label={(t.ratingLabels as string[])[star - 1]}
                  >
                    <span style={{ color: star <= (ratingHover || rating) ? '#F59E0B' : '#D1D5DB' }}>★</span>
                  </button>
                ))}
              </div>
              {rating > 0 && (
                <p className="text-[12px] text-gray-400 mt-2 mb-3">
                  {(t.ratingLabels as string[])[rating - 1]}
                </p>
              )}
              {rating > 0 && rating < 5 && (
                <textarea
                  value={ratingComment}
                  onChange={e => setRatingComment(e.target.value)}
                  placeholder={t.ratingCommentPlaceholder as string}
                  rows={3}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-[13px] text-gray-800 resize-none outline-none focus:border-orange-400 transition-colors mb-2 text-left"
                />
              )}
              {rating > 0 && (
                <button
                  onClick={async () => {
                    setRatingSubmitted(true);
                    try {
                      await fetch('/api/order/rating', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ rating, comment: ratingComment, orderName: successOrderName }),
                      });
                    } catch {}
                  }}
                  className="w-full py-2.5 rounded-xl text-[14px] font-bold text-white transition-opacity active:opacity-80"
                  style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)' }}
                >
                  {t.ratingCommentSend}
                </button>
              )}
            </>
          )}
        </div>

        <button onClick={() => { setRating(0); setRatingHover(0); setRatingSubmitted(false); setRatingComment(''); setRatingCommentSent(false); setView('catalog'); }}
          className="w-full py-4 rounded-2xl text-[15px] font-bold text-white"
          style={{ background: 'linear-gradient(135deg,#FF6B35,#FF4500)', boxShadow: '0 8px 24px rgba(255,107,53,0.35)' }}>
          {t.newOrder}
        </button>
      </div>
    </div>
  );
}

export default function OrderPage() {
  return (
    <div style={{ colorScheme: 'light' }}>
      <OrderPageContent submitApiUrl="/api/order/submit" />
    </div>
  );
}
