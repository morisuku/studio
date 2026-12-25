// Booking (Calendar + Form), Flow, FAQ, Access, SNS, Footer
const { useState: useState2, useEffect: useEffect2, useMemo: useMemo2 } = React;

// ───────── 予約設定 ─────────
// 予約受付開始日（この日より前は予約不可）。
const BOOKING_START_ISO = "2026-08-01";
// 移行時は2026年12月末まで公開し、その後は常に2か月先の月末まで自動公開する。
const BOOKING_SPECIAL_END_ISO = "2026-12-31";
const getBookingEndDate = (baseDate = new Date()) => {
  const rollingEnd = new Date(baseDate.getFullYear(), baseDate.getMonth() + 3, 0);
  rollingEnd.setHours(0, 0, 0, 0);
  const specialEnd = new Date(BOOKING_SPECIAL_END_ISO + "T00:00:00");
  return rollingEnd > specialEnd ? rollingEnd : specialEnd;
};
const getBookingEndISO = () => utilToISO(getBookingEndDate());
// プレオープン特典（無料撮影サービス）の対象期間。この期間の予約だけ無料撮影の選択肢を表示。
// ※現在は無効（過去日を設定して特典を非表示にしている）。再度使う場合は対象期間を設定する。
const PREOPEN_START_ISO = "2000-01-01";
const PREOPEN_END_ISO   = "2000-01-01";
// 撮影サービス（写真のみ・1日1組限定）の受付開始日。この日以降の利用日だけ撮影を選べる。
const PHOTO_SERVICE_START_ISO = "2026-12-01";
// 12月限定「選べる冬の特典」の対象利用日。この期間の日を選ぶと、ご要望欄の上に案内を表示。
const WINTER_PERK_START_ISO = "2026-12-01";
const WINTER_PERK_END_ISO   = "2026-12-31";
const SELECTABLE_BOOTHS = [
  { id:"chinese", label:"中華ブース" },
  { id:"pink", label:"ピンクブース" },
  { id:"gaming", label:"ゲーミングブース" },
  { id:"neon", label:"ネオンブース" },
];
const isPrivatePlan = (plan) => String(plan || "").startsWith("private-");
const isSharedPlan = (plan) => String(plan || "").startsWith("shared-");
const occupiedSlotTimes = (booking) => {
  const times = [booking.time];
  if (String(booking.plan || "").endsWith("weekday-2slot")) {
    const weekday = ["09:00", "12:30", "16:00", "19:30"];
    const index = weekday.indexOf(booking.time);
    if (index >= 0 && index + 1 < weekday.length) times.push(weekday[index + 1]);
  }
  return times;
};
const bookingTimeRange = (booking) => {
  const weekdayEnd = { "09:00":"12:00", "12:30":"15:30", "16:00":"19:00", "19:30":"22:30" };
  const weekdayDoubleEnd = { "09:00":"15:00", "12:30":"18:30", "16:00":"22:00" };
  const weekendEnd = { "09:00":"14:00", "14:30":"19:30" };
  const plan = String(booking.plan || "");
  const end = plan.endsWith("weekday-2slot")
    ? weekdayDoubleEnd[booking.time]
    : plan.endsWith("weekend-1slot")
      ? weekendEnd[booking.time]
      : weekdayEnd[booking.time];
  return end ? `${booking.time}-${end}` : booking.time;
};
const bookingBoothNames = (booking) => (booking.booths || []).map(id => {
  const booth = SELECTABLE_BOOTHS.find(item => item.id === id);
  return booth ? booth.label.replace("ブース", "") : id;
}).join("/");
const planDurationMinutes = (plan) => String(plan || "").endsWith("weekday-2slot") ? 360
  : String(plan || "").endsWith("weekend-1slot") ? 300 : 180;
const timeToMinutes = (time) => {
  const [hour, minute] = String(time || "0:0").split(":").map(Number);
  return hour * 60 + minute;
};
const bookingOverlaps = (booking, candidateTime, candidatePlan) => {
  const firstStart = timeToMinutes(booking.time);
  const firstEnd = firstStart + planDurationMinutes(booking.plan);
  const secondStart = timeToMinutes(candidateTime);
  const secondEnd = secondStart + planDurationMinutes(candidatePlan);
  return firstStart < secondEnd && secondStart < firstEnd;
};

// ───────── BOOKING: CALENDAR ─────────
function Calendar({ selectedDate, onSelect, bookings, holidays, closedDays }) {
  const [month, setMonth] = useState2(() => {
    const d = new Date();
    // 2026年7月だけは、オープン月の2026年8月を初期表示する
    if (d.getFullYear() === 2026 && d.getMonth() === 6) {
      return new Date(2026, 7, 1);
    }
    d.setDate(1);
    d.setHours(0,0,0,0);
    return d;
  });
  const [popup, setPopup] = useState2(null);
  const today = utilTodayISO();               // Dateオブジェクト（既存処理用に残す）
  const todayStr = utilToISO(today);          // yyyy-MM-dd 文字列（日付比較用）
  const bookingEndDate = getBookingEndDate(today);
  const bookingEndStr = utilToISO(bookingEndDate);
  const bookingEndMonth = new Date(bookingEndDate.getFullYear(), bookingEndDate.getMonth(), 1);

  const cells = useMemo2(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const startWd = first.getDay();
    const daysInMonth = new Date(month.getFullYear(), month.getMonth()+1, 0).getDate();
    const prevDays = new Date(month.getFullYear(), month.getMonth(), 0).getDate();
    const arr = [];
    for (let i = startWd - 1; i >= 0; i--) {
      arr.push({ date: new Date(month.getFullYear(), month.getMonth()-1, prevDays - i), outMonth: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push({ date: new Date(month.getFullYear(), month.getMonth(), d), outMonth: false });
    }
    while (arr.length % 7 !== 0) {
      const last = arr[arr.length-1].date;
      arr.push({ date: new Date(last.getFullYear(), last.getMonth(), last.getDate()+1), outMonth: true });
    }
    return arr;
  }, [month]);

  const monthLabel = `${month.getFullYear()}.${String(month.getMonth()+1).padStart(2,"0")}`;

  const bookingsByDate = useMemo2(() => {
    const m = {};
    bookings.forEach(b => {
      if (!m[b.date]) m[b.date] = [];
      m[b.date].push(b);
    });
    return m;
  }, [bookings]);

  useEffect2(() => {
    if (!popup) return;
    const h = (e) => {
      if (!e.target.closest('.cal-popup') && !e.target.closest('.cal-cell')) setPopup(null);
    };
    document.addEventListener('click', h);
    return () => document.removeEventListener('click', h);
  }, [popup]);

  const handleCellClick = (e, c, isPast, iso) => {
    if (isPast || c.outMonth) return;
    const dayBookings = bookingsByDate[iso] || [];
    const rect = e.currentTarget.getBoundingClientRect();
    const containerRect = e.currentTarget.closest('.calendar').getBoundingClientRect();
    setPopup({
      date: c.date,
      iso,
      items: dayBookings,
      x: rect.left - containerRect.left + rect.width/2,
      y: rect.bottom - containerRect.top + 8,
    });
    onSelect(c.date);
  };

  // 新制度では同時間帯最大2組。貸切予約がある日は満席扱い。
  const availByBookings = (iso) => {
    const items = bookingsByDate[iso] || [];
    if (!items.length) return "ok";
    const d = new Date(iso + "T00:00:00");
    const weekend = [0, 6].includes(d.getDay()) || (holidays || []).includes(iso);
    const slots = weekend ? ["09:00", "14:30"] : ["09:00", "12:30", "16:00", "19:30"];
    const allBlocked = slots.every(slot => {
      const inSlot = items.filter(b => occupiedSlotTimes(b).includes(slot));
      return inSlot.some(b => isPrivatePlan(b.plan) || (!isPrivatePlan(b.plan) && !isSharedPlan(b.plan))) || inSlot.length >= 2;
    });
    if (allBlocked) return "full";
    if (items.length) return "few";
    return "ok";
  };

  const changeMonth = (offset) => {
    const nextMonth = utilAddMonths(month, offset);
    const firstDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), 1);
    if (firstDay > bookingEndMonth) return;
    setPopup(null);
    setMonth(firstDay);
    onSelect(firstDay);
  };

  const canGoNext = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= bookingEndMonth;

  return (
    <div className="calendar" style={{position:'relative'}}>
      <div className="cal-head">
        <h3>{monthLabel}</h3>
        <div className="cal-nav">
          <button onClick={() => changeMonth(-1)}>‹</button>
          <button onClick={() => changeMonth(1)} disabled={!canGoNext} aria-label={canGoNext ? "次の月" : "現在公開中の最終月です"}>›</button>
        </div>
      </div>
      <div className="cal-grid">
        {["日","月","火","水","木","金","土"].map(w => <div key={w} className="cal-wd">{w}</div>)}
        {cells.map((c, i) => {
          const iso = utilToISO(c.date);
          const isClosed = (closedDays || []).includes(iso);
          const isOutsideBookingWindow = iso > bookingEndStr;
          // 今日より前、予約受付開始日より前、受付期間外、または休業日は予約不可
          const isPast = (iso < todayStr) || (iso < BOOKING_START_ISO) || isOutsideBookingWindow || isClosed;
          const av = isClosed ? "full" : availByBookings(iso);
          const isSel = selectedDate && utilSameDay(c.date, selectedDate);
          const hasBooking = !!bookingsByDate[iso];
          const isHoliday = (holidays || []).includes(iso);
          const classes = ["cal-cell"];
          if (c.outMonth) classes.push("out-month");
          else classes.push("in-month");
          if (isPast) classes.push("past");
          if (isClosed) classes.push("closed");
          if (isSel) classes.push("selected");
          if (hasBooking) classes.push("has-booking");
          if (isHoliday) classes.push("holiday");
          return (
            <div key={i} className={classes.join(" ")}
                 onClick={(e) => handleCellClick(e, c, isPast, iso)}>
              <span className="day-num">{c.date.getDate()}</span>
              {!c.outMonth && !isOutsideBookingWindow && (isClosed || (iso >= todayStr && iso >= BOOKING_START_ISO)) && (
                <span className={`avail ${av}`}>{av==="ok"?"○":av==="few"?"△":"×"}</span>
              )}
              {hasBooking && <span className="booking-dot" aria-hidden="true"></span>}
            </div>
          );
        })}
      </div>
      <div className="cal-legend">
        <span><span className="sym" style={{color:"#3BA37A"}}>○</span> 空きあり</span>
        <span><span className="sym" style={{color:"#E09F3E"}}>△</span> 残りわずか</span>
        <span><span className="sym" style={{color:"var(--china)"}}>×</span> 満席</span>
        <span><span className="sym" style={{background:"#FF8FB8", display:"inline-block", width:12, height:12, borderRadius:"50%"}}></span> ご予約済</span>
      </div>
      <p className="booking-window-note">現在、{bookingEndDate.getFullYear()}年{bookingEndDate.getMonth()+1}月{bookingEndDate.getDate()}日までご予約いただけます。</p>

      {popup && (
        <div className="cal-popup"
             onClick={(e) => e.stopPropagation()}>
          <button className="cal-popup-close" onClick={() => setPopup(null)} aria-label="close">×</button>
          <div className="cal-popup-date">
            {popup.date.getFullYear()}年{popup.date.getMonth()+1}月{popup.date.getDate()}日
            （{["日","月","火","水","木","金","土"][popup.date.getDay()]}）
          </div>
          {popup.items.length === 0 ? (
            <div className="cal-popup-empty">
              <div className="cal-popup-empty-mark">○</div>
              <div>この日の予約はまだありません</div>
              <div className="cal-popup-hint">下のフォームから予約できます</div>
            </div>
          ) : (
            <>
              <div className="cal-popup-count">{popup.items.length}件のご予約</div>
              <ul className="cal-popup-list">
                {popup.items.map(b => (
                  <li key={b.id}>
                    <span className="cal-popup-time">{bookingTimeRange(b)}</span>
                    {isPrivatePlan(b.plan) ? (
                      <span className="cal-popup-name cal-popup-private">全ブース 予約済（完全貸切）</span>
                    ) : isSharedPlan(b.plan) ? (
                      <span className="cal-popup-reservation">
                        <span className="cal-popup-booth-chip">{bookingBoothNames(b) || "ブース情報なし"}</span>
                        <span className="cal-popup-name">予約済</span>
                      </span>
                    ) : (
                      <span className="cal-popup-name">予約済み</span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// 空き状況（予約送信前の簡易チェック用）
function availByDate(date) {
  return "ok";
}

// ───────── BOOKING: FORM ─────────
function BookingForm({ selectedDate, onBooked, bookings, holidays }) {
  const [name, setName] = useState2("");
  const [email, setEmail] = useState2("");
  const [phone, setPhone] = useState2("");
  const [xAccount, setXAccount] = useState2("");
  const [people, setPeople] = useState2(2);
  const [plan, setPlan] = useState2("shared-weekday-1slot");
  const [time, setTime] = useState2("10:00");
  const [note, setNote] = useState2("");
  const [kana, setKana] = useState2("");
  const [age, setAge] = useState2("");
  const [groupHasMinor, setGroupHasMinor] = useState2(false);
  const [validatedAge, setValidatedAge] = useState2("");
  const [minorAutoChecked, setMinorAutoChecked] = useState2(false);
  const [shooting, setShooting] = useState2("none");
  const [couponCode, setCouponCode] = useState2("");
  const [couponStatus, setCouponStatus] = useState2({ state:"idle", message:"", discount:0, remaining:null, name:"" });
  // 次回割引（受付で登録されたX IDのみ表示）
  const [nextDiscount, setNextDiscount] = useState2({ state:"idle", discount:0, name:"" });
  const [wantNextDiscount, setWantNextDiscount] = useState2(false);
  const [booths, setBooths] = useState2([]);
  const [agreed, setAgreed] = useState2(false);
  const [largeGroupAgreed, setLargeGroupAgreed] = useState2(false);
  const [confirmOpen, setConfirmOpen] = useState2(false);
  const reservationHolderIsMinor = validatedAge !== "" && Number(validatedAge) <= 18;
  const xAccountValid = /^@[A-Za-z0-9_]{1,15}$/.test(xAccount);
  const normalizedCouponCode = couponCode.trim().toUpperCase();
  const nextDiscountAvailable = nextDiscount.state === "available";
  const useNextDiscount = nextDiscountAvailable && wantNextDiscount;

  const changeAge = (value) => {
    const nextAge = value.replace(/[^0-9]/g, "");
    setAge(nextAge);
    setValidatedAge("");
  };

  const validateAge = () => {
    setValidatedAge(age);
    if (age !== "" && Number(age) <= 18) {
      setGroupHasMinor(true);
      setMinorAutoChecked(true);
    } else if (minorAutoChecked) {
      setGroupHasMinor(false);
      setMinorAutoChecked(false);
    }
  };

  const av = selectedDate ? availByDate(selectedDate) : null;

  const planHours = {
    "shared-weekday-1slot": 3, "shared-weekday-2slot": 6, "shared-weekend-1slot": 5,
    "private-weekday-1slot": 3, "private-weekday-2slot": 6, "private-weekend-1slot": 5,
  };

  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

  // その日の予約済みを取得
  const dayBookings = selectedDate
    ? (bookings || []).filter(b => b.date === utilToISO(selectedDate))
    : [];

  // 選択日が土日または祝日かどうか判定（先に定義）
  const selectedISO = selectedDate ? utilToISO(selectedDate) : "";
  // プレオープン特典期間（無料撮影サービス対象）かどうか
  const isPreopen = selectedISO >= PREOPEN_START_ISO && selectedISO <= PREOPEN_END_ISO;
  // 撮影サービス（写真のみ）を受け付ける日かどうか
  const isPhotoServiceOpen = selectedISO !== "" && selectedISO >= PHOTO_SERVICE_START_ISO;
  // 12月限定「選べる冬の特典」の対象日かどうか
  const isWinterPerk = selectedISO >= WINTER_PERK_START_ISO && selectedISO <= WINTER_PERK_END_ISO;
  const isWeekend = selectedDate
    ? [0, 6].includes(selectedDate.getDay()) || (holidays || []).includes(selectedISO)
    : false;

  // 平日：09:00 / 12:30 / 16:00 / 19:30の4択
  // 土日祝：09:00 / 14:30の2択
  const WEEKDAY_SLOTS = ["09:00", "12:30", "16:00", "19:30"];

  // 予約が占有する全スロットを集計
  // 平日2連枠(weekday-2slot)は開始スロット＋次のスロットの2つを占有する
  const bookedTimes = new Set();
  dayBookings.forEach(b => occupiedSlotTimes(b).forEach(t => bookedTimes.add(t)));

  const bookingsAt = (slotTime) => dayBookings.filter(b => occupiedSlotTimes(b).includes(slotTime));
  const slotBlockedForPlan = (slotTime, candidatePlan) => {
    const items = bookingsAt(slotTime);
    if (isPrivatePlan(candidatePlan)) return items.length > 0;
    return items.some(b => isPrivatePlan(b.plan) || (!isPrivatePlan(b.plan) && !isSharedPlan(b.plan))) || items.length >= 2;
  };

  // 2連枠は「次のスロットも空いている」場合のみ可能
  const canDouble = (t, candidatePlan = plan) => {
    const idx = WEEKDAY_SLOTS.indexOf(t);
    if (idx === -1 || idx + 1 >= WEEKDAY_SLOTS.length) return false; // 19:30は次がない
    return !slotBlockedForPlan(t, candidatePlan) && !slotBlockedForPlan(WEEKDAY_SLOTS[idx + 1], candidatePlan);
  };

  const SLOTS = isWeekend
    ? [
        { time: "09:00", allow6h: false, disabled: slotBlockedForPlan("09:00", plan) },
        { time: "14:30", allow6h: false, disabled: slotBlockedForPlan("14:30", plan) },
      ]
    : [
        { time: "09:00", allow6h: canDouble("09:00"), disabled: slotBlockedForPlan("09:00", plan) },
        { time: "12:30", allow6h: canDouble("12:30"), disabled: slotBlockedForPlan("12:30", plan) },
        { time: "16:00", allow6h: canDouble("16:00"), disabled: slotBlockedForPlan("16:00", plan) },
        { time: "19:30", allow6h: false, disabled: slotBlockedForPlan("19:30", plan) },
      ];

  // 選択中の枠情報
  const currentSlot = SLOTS.find(s => s.time === time) || SLOTS[0];
  const isLateStart = currentSlot ? !currentSlot.allow6h : false;

  // 2連枠不可の枠を選んでいるのに2連枠プランなら1枠に切替
  React.useEffect(() => {
    if (!SLOTS.find(s => s.time === time)) {
      setTime(SLOTS[0]?.time || "09:00");
    }
  }, [time, isWeekend, dayBookings.length]);

  // 日付変更時にプランを自動切替
  React.useEffect(() => {
    if (!selectedDate) return;
    const prefix = isPrivatePlan(plan) ? "private" : "shared";
    if (isWeekend && plan.includes("weekday")) {
      setPlan(prefix + "-weekend-1slot");
    } else if (!isWeekend && plan.includes("weekend")) {
      if (people > 8) changePlan("private-weekday-2slot");
      else setPlan(prefix + "-weekday-1slot");
    }
    // プレオープン期間外の日で無料撮影が選ばれていたら解除
    if (!isPreopen && shooting === "free-photo-3h") {
      setShooting("none");
    }
  }, [selectedDate]);

  React.useEffect(() => {
    if (people > 8) {
      // 9〜15名は完全貸切の平日6時間・休日5時間のみ
      if (plan !== "private-weekday-2slot" && plan !== "private-weekend-1slot") {
        changePlan(isWeekend ? "private-weekend-1slot" : "private-weekday-2slot");
      }
      setBooths([]);
    } else {
      setLargeGroupAgreed(false);
      if (people > 4 && !isPrivatePlan(plan)) {
        setPlan(isWeekend ? "private-weekend-1slot" : "private-weekday-1slot");
        setBooths([]);
      }
    }
  }, [people]);
  const isLargeGroup = people > 8;
  const extraPeopleFee = Math.max(0, people - 8) * 3000;

  const reservedBooths = new Set(dayBookings
    .filter(b => bookingOverlaps(b, time, plan))
    .flatMap(b => b.booths || []));
  // 撮影サービスは1日1組限定：その日に撮影付きの予約が1件でもあれば受付不可
  const shootingUnavailable = dayBookings.some(b => b.shooting && b.shooting !== "none");
  const toggleBooth = (boothId) => {
    if (reservedBooths.has(boothId)) return;
    setBooths(current => current.includes(boothId)
      ? current.filter(id => id !== boothId)
      : current.length < 2 ? [...current, boothId] : current);
  };

  const selectedDateInBookingWindow = selectedDate && selectedISO >= utilToISO(utilTodayISO()) && selectedISO >= BOOKING_START_ISO && selectedISO <= getBookingEndISO();
  const canSubmit = selectedDateInBookingWindow && name && kana && age && people && email && phone && xAccountValid && agreed
    && (isPrivatePlan(plan) || (booths.length >= 1 && booths.length <= 2))
    && SLOTS.find(s => s.time === time) && !SLOTS.find(s => s.time === time)?.disabled
    && (!plan.endsWith("weekday-2slot") || currentSlot?.allow6h)
    && (!isLargeGroup || ((plan === "private-weekday-2slot" || plan === "private-weekend-1slot") && largeGroupAgreed))
    && (!shootingUnavailable || shooting === "none")
    && (isPhotoServiceOpen || shooting === "none")
    && (!normalizedCouponCode || couponStatus.state === "valid")
    && !(wantNextDiscount && nextDiscount.state === "checking");

  // X IDと利用日がそろったら、次回割引が使えるか確認する
  React.useEffect(() => {
    if (!xAccountValid || !selectedDate) {
      setNextDiscount({ state:"idle", discount:0, name:"" });
      return;
    }
    let cancelled = false;
    setNextDiscount({ state:"checking", discount:0, name:"" });
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ action:"nextDiscountStatus", xAccount, date:selectedISO });
        const res = await fetch(GAS_URL + "?" + params.toString() + "&t=" + Date.now());
        const result = await res.json();
        if (cancelled) return;
        setNextDiscount(result.available === true
          ? { state:"available", discount:Number(result.discount || 0), name:result.name || "次回割引" }
          : { state:"none", discount:0, name:"" });
      } catch (err) {
        if (!cancelled) setNextDiscount({ state:"none", discount:0, name:"" });
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [xAccount, xAccountValid, selectedISO]);

  // 別のIDに変えたときは選び直してもらう
  React.useEffect(() => { setWantNextDiscount(false); }, [xAccount]);

  React.useEffect(() => {
    if ((shootingUnavailable || !isPhotoServiceOpen) && shooting !== "none") setShooting("none");
  }, [shootingUnavailable, isPhotoServiceOpen, time, plan, selectedISO]);

  React.useEffect(() => {
    if (couponStatus.state !== "idle") {
      setCouponStatus({ state:"idle", message:"日付または撮影サービスを変更したため、もう一度クーポンを適用してください。", discount:0, remaining:null, name:"" });
    }
  }, [selectedISO, shooting]);

  const changePlan = (nextPlan) => {
    setPlan(nextPlan);
    if (nextPlan.endsWith("weekday-2slot")) {
      const availableStart = WEEKDAY_SLOTS.find(t => canDouble(t, nextPlan));
      if (availableStart) setTime(availableStart);
    }
    if (isPrivatePlan(nextPlan)) setBooths([]);
  };

  const [submitting, setSubmitting] = useState2(false);

  const planDetails = {
    "shared-weekday-1slot": { label:"2ブース確保・平日3時間", price:7000 },
    "shared-weekday-2slot": { label:"2ブース確保・平日6時間", price:12000 },
    "shared-weekend-1slot": { label:"2ブース確保・休日5時間", price:14000 },
    "private-weekday-1slot": { label:"完全貸切・平日3時間", price:12000 },
    "private-weekday-2slot": { label:"完全貸切・平日6時間", price:20000 },
    "private-weekend-1slot": { label:"完全貸切・休日5時間", price:24000 },
  };
  const shootingDetails = {
    "none": { label:"希望しない", price:0 },
    "free-photo-3h": { label:"無料撮影サービス（写真3時間）", price:0 },
    "photo-1h": { label:"写真撮影 1時間", price:4000 },
    "photo-2h": { label:"写真撮影 2時間", price:7000 },
    "photo-3h": { label:"写真撮影 3時間", price:10000 },
    "video-1h": { label:"動画撮影・編集 1時間", price:8000 },
    "video-2h": { label:"動画撮影・編集 2時間", price:12000 },
  };
  const addHours = (start, hours) => {
    const minutes = toMin(start) + hours * 60;
    return `${String(Math.floor(minutes / 60)).padStart(2,"0")}:${String(minutes % 60).padStart(2,"0")}`;
  };
  const selectedPlan = planDetails[plan] || { label:plan, price:0 };
  const selectedShooting = shootingDetails[shooting] || { label:shooting, price:0 };
  const couponDiscount = couponStatus.state === "valid" ? couponStatus.discount : 0;
  const nextDiscountAmount = useNextDiscount ? nextDiscount.discount : 0;
  const totalPrice = selectedPlan.price + extraPeopleFee + selectedShooting.price - couponDiscount - nextDiscountAmount;
  const boothLabels = booths.map(id => SELECTABLE_BOOTHS.find(b => b.id === id)?.label).filter(Boolean);

  const submit = (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setConfirmOpen(true);
  };

  const applyCoupon = async () => {
    if (!normalizedCouponCode) {
      setCouponStatus({ state:"invalid", message:"クーポンコードを入力してください。", discount:0, remaining:null, name:"" });
      return;
    }
    if (!selectedDate) {
      setCouponStatus({ state:"invalid", message:"先にカレンダーから利用日を選択してください。", discount:0, remaining:null, name:"" });
      return;
    }
    setCouponStatus({ state:"checking", message:"クーポンを確認しています…", discount:0, remaining:null, name:"" });
    try {
      const params = new URLSearchParams({
        action:"couponStatus", code:normalizedCouponCode, date:selectedISO, shooting:shooting
      });
      const res = await fetch(GAS_URL + "?" + params.toString() + "&t=" + Date.now());
      const result = await res.json();
      if (result.valid) {
        setCouponCode(normalizedCouponCode);
        setCouponStatus({ state:"valid", message:result.message, discount:Number(result.discount || 0), remaining:result.remaining, name:result.name || "" });
      } else {
        setCouponStatus({ state:"invalid", message:result.message || "クーポンを利用できません。", discount:0, remaining:null, name:"" });
      }
    } catch (err) {
      setCouponStatus({ state:"invalid", message:"クーポンを確認できませんでした。時間をおいて再度お試しください。", discount:0, remaining:null, name:"" });
    }
  };

  const confirmBooking = async () => {
    if (!canSubmit || submitting) return;
    const booking = {
      id: "B-" + Date.now().toString(36).toUpperCase(),
      date: utilToISO(selectedDate),
      time, plan, people, largeGroupAgreed: isLargeGroup && largeGroupAgreed,
      name, kana, age, groupHasMinor, xAccount,
      email, phone, note, shooting, booths,
      couponCode: couponStatus.state === "valid" ? normalizedCouponCode : "",
      useNextDiscount,
      submittedAt: new Date().toISOString(),
    };
    setSubmitting(true);
    try {
      const res = await fetch(GAS_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(booking),
      });
      const result = await res.json();
      if (result.status === "ok") {
        setConfirmOpen(false);
        onBooked(booking);
        setName(""); setKana(""); setAge(""); setValidatedAge("");
        setGroupHasMinor(false); setMinorAutoChecked(false);
        setEmail(""); setPhone(""); setXAccount(""); setWantNextDiscount(false); setNote(""); setShooting("none"); setBooths([]); setAgreed(false); setLargeGroupAgreed(false);
        setCouponCode(""); setCouponStatus({ state:"idle", message:"", discount:0, remaining:null, name:"" });
        if (result.warning) alert(result.warning);
      } else {
        alert("送信に失敗しました: " + (result.message || "不明なエラー"));
      }
    } catch(err) {
      alert("送信に失敗しました。時間をおいて再度お試しください。");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="booking-form">
      <h3>ご予約フォーム</h3>
      <p className="sub">
        {selectedDate
          ? <>選択中: <b>{selectedDate.getFullYear()}年{selectedDate.getMonth()+1}月{selectedDate.getDate()}日（{["日","月","火","水","木","金","土"][selectedDate.getDay()]}）</b></>
          : "← カレンダーから日付を選んでください"}
      </p>

      <form onSubmit={submit}>
        <div className="form-grid-2">
          <div className="form-row">
            <label>開始時刻 <span className="req">*</span></label>
            <select value={time} onChange={e=>setTime(e.target.value)}>
              {SLOTS.map(slot => (
                <option key={slot.time} value={slot.time} disabled={slot.disabled}>
                  {slot.time}{slot.disabled ? " (予約済)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <label>プラン <span className="req">*</span></label>
            <select value={plan} onChange={e=>changePlan(e.target.value)}>
              {!isWeekend && people <= 4 && <option value="shared-weekday-1slot">2ブース確保・平日3h / ¥7,000</option>}
              {!isWeekend && time !== "19:30" && people <= 4 && <option value="shared-weekday-2slot">2ブース確保・平日6h / ¥12,000</option>}
              {isWeekend && people <= 4 && <option value="shared-weekend-1slot">2ブース確保・休日5h / ¥14,000</option>}
              {!isWeekend && !isLargeGroup && <option value="private-weekday-1slot">完全貸切・平日3h / ¥12,000</option>}
              {!isWeekend && time !== "19:30" && <option value="private-weekday-2slot">完全貸切・平日6h / ¥{(20000 + extraPeopleFee).toLocaleString()}{isLargeGroup ? `（${people}名）` : ""}</option>}
              {isWeekend && <option value="private-weekend-1slot">完全貸切・休日5h / ¥{(24000 + extraPeopleFee).toLocaleString()}{isLargeGroup ? `（${people}名）` : ""}</option>}
            </select>
          </div>
        </div>

        {isSharedPlan(plan) && (
          <div className="form-row">
            <label>確保するブース <span className="req">*</span></label>
            <div className="booth-checkbox-grid">
              {SELECTABLE_BOOTHS.map(booth => {
                const unavailable = reservedBooths.has(booth.id);
                return (
                  <label key={booth.id} className={`booth-checkbox ${unavailable ? "disabled" : ""}`}>
                    <input type="checkbox" checked={booths.includes(booth.id)} disabled={unavailable}
                      onChange={() => toggleBooth(booth.id)} />
                    <span>{booth.label}{unavailable ? "（予約済）" : ""}</span>
                  </label>
                );
              })}
            </div>
            <p className="form-help">1〜2ブースを選択してください。選択したブースは予約時間中、他グループと共用しません。背景紙ブースは共用です（ゴシックアイテム・スモーク・ミラーシートは完全貸切プランのみ）。</p>
          </div>
        )}

        <div className="form-grid-2">
          <div className="form-row">
            <label>お名前 <span className="req">*</span></label>
            <input type="text" value={name} onChange={e=>setName(e.target.value)} placeholder="山田 花子" />
          </div>
          <div className="form-row">
            <label>フリガナ <span className="req">*</span></label>
            <input type="text" value={kana} onChange={e=>setKana(e.target.value)} placeholder="ヤマダ ハナコ" />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-row">
            <label>年齢 <span className="req">*</span></label>
            <input type="text" value={age} onChange={e=>changeAge(e.target.value)} onBlur={validateAge} placeholder="22" inputMode="numeric" />
            <label className="minor-checkbox">
              <input
                type="checkbox"
                checked={groupHasMinor}
                disabled={reservationHolderIsMinor}
                onChange={e=>{
                  setGroupHasMinor(e.target.checked);
                  setMinorAutoChecked(false);
                }}
              />
              <span>グループ内に未成年がいる</span>
            </label>
            <p className="form-help minor-help">
              {reservationHolderIsMinor
                ? "予約者が18歳以下のため、自動でチェックされています。確認メールに親権者同意書を添付します。"
                : "チェックした場合、予約確認メールに親権者同意書を添付します。"}
            </p>
          </div>
          <div className="form-row">
            <label>ご利用人数 <span className="req">*</span></label>
            <select value={people} onChange={e=>setPeople(+e.target.value)}>
              <option value={1}>1名</option>
              <option value={2}>2名</option>
              <option value={3}>3名</option>
              <option value={4}>4名</option>
              <option value={5}>5名</option>
              <option value={6}>6名</option>
              <option value={7}>7名</option>
              <option value={8}>8名</option>
              {[9, 10, 11, 12, 13, 14, 15].map(n => (
                <option key={n} value={n}>{n}名（+¥{((n - 8) * 3000).toLocaleString()}）</option>
              ))}
            </select>
            <p className="form-help">カメラマン、アシスタント、見学者、付き添いを含む全員の人数です。5名以上は完全貸切になります。9〜15名は完全貸切の平日6時間・休日5時間のみで、9人目から1名につき¥3,000が加算されます。</p>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="form-row">
            <label>メールアドレス <span className="req">*</span></label>
            <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="form-row">
            <label>電話番号 <span className="req">*</span></label>
            <input type="tel" value={phone} onChange={e=>setPhone(e.target.value.replace(/[^0-9-]/g, ""))} placeholder="090-0000-0000" inputMode="numeric" />
          </div>
        </div>

        <div className="form-row">
          <label>XアカウントID（@から始まるユーザー名） <span className="req">*</span></label>
          <input
            type="text"
            value={xAccount}
            onChange={e=>setXAccount(e.target.value.replace(/\s/g, ""))}
            onBlur={()=>setXAccount(current => /^[A-Za-z0-9_]{1,15}$/.test(current) ? "@" + current : current.replace(/^＠/, "@"))}
            placeholder="@morisuku_studio"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
          />
          <p className="form-help">
            @から始まる公開アカウントIDをご入力ください（鍵アカウント不可）。詳しくは<a href="terms.html?v=header-v70#s15" target="_blank" rel="noopener noreferrer">利用規約</a>をご確認ください。
          </p>
          {xAccount && !xAccountValid && <p className="form-help" style={{color:"var(--china)", fontWeight:"bold"}}>※ @から始まる半角英数字・アンダーバーのIDを入力してください。</p>}
        </div>

        <div className="form-row">
          <label>撮影サービス</label>
          <select value={shooting} onChange={e => setShooting(e.target.value)} disabled={!isPhotoServiceOpen || shootingUnavailable}>
            <option value="none">
              {!selectedDate ? "先に日付を選択してください"
                : !isPhotoServiceOpen ? "2026年12月1日以降のご利用日から受付"
                : shootingUnavailable ? "この日は受付終了（1日1組限定）"
                : "希望しない"}
            </option>
            {isPreopen && <option value="free-photo-3h" disabled={shootingUnavailable}>無料撮影サービス（写真3h）/ ¥0</option>}
            <option value="photo-1h" disabled={shootingUnavailable}>写真 1h / ¥4,000</option>
            <option value="photo-2h" disabled={shootingUnavailable}>写真 2h / ¥7,000</option>
            <option value="photo-3h" disabled={shootingUnavailable}>写真 3h / ¥10,000</option>
            {/* 動画は現在停止中のため選択不可 */}
            <option value="video-1h" disabled>動画（編集込）1h / ¥8,000（現在停止中）</option>
            <option value="video-2h" disabled>動画（編集込）2h / ¥12,000（現在停止中）</option>
          </select>
          <p className="form-help">撮影サービスは写真撮影のみ・1日1組様限定です（2026年12月1日〜）。動画は現在停止中です。</p>
          {isPhotoServiceOpen && shootingUnavailable && (
            <p style={{fontSize:12, color:"var(--china)", marginTop:6, fontWeight:"bold"}}>
              ※この日の撮影サービスはご予約済みのため、お選びいただけません。スタジオのみご予約可能です。
            </p>
          )}
          {isPreopen && (
            <p style={{fontSize:12, color:"var(--pink-deep)", marginTop:6, fontWeight:"bold"}}>
              ※各日先着1組様限定。2組目以降のお申込みは通常料金でのご案内となります。
            </p>
          )}
          {shooting !== "none" && (
            <p style={{fontSize:12, color:"var(--sub)", marginTop:6}}>
              ※撮影サービスの時間はスタジオご利用時間とは別途となります
            </p>
          )}
        </div>

        {nextDiscountAvailable && (
          <div className="form-row next-discount">
            <label className="next-discount-check">
              <input type="checkbox" checked={wantNextDiscount} disabled={!!normalizedCouponCode}
                onChange={e => setWantNextDiscount(e.target.checked)} />
              <span><b>🎁 次回割引を使う（−¥{nextDiscount.discount.toLocaleString()}）</b></span>
            </label>
            <p className="form-help">
              {normalizedCouponCode
                ? "クーポンコードとは併用できません。使う場合はクーポンコードを消してください。"
                : "前回ご来店時の特典「次回1,000円OFF」をご利用いただけます（クーポンコードとの併用不可）。"}
            </p>
          </div>
        )}

        <div className="form-row coupon-field">
          <label>クーポンコード（お持ちの方のみ）</label>
          <div className="coupon-input-row">
            <input
              type="text"
              value={couponCode}
              onChange={e=>{
                setCouponCode(e.target.value.replace(/\s/g, "").toUpperCase());
                setCouponStatus({ state:"idle", message:"", discount:0, remaining:null, name:"" });
              }}
              disabled={useNextDiscount}
              placeholder={useNextDiscount ? "次回割引と併用できません" : "クーポンコードを入力"}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck="false"
            />
            <button type="button" onClick={applyCoupon} disabled={couponStatus.state === "checking" || useNextDiscount}>適用する</button>
          </div>
          {couponStatus.message && (
            <p className={`coupon-message ${couponStatus.state}`}>{couponStatus.message}</p>
          )}
          <p className="form-help">対象の利用日と写真撮影サービスを選択してから適用してください。</p>
        </div>

        <div className="form-row">
          <label>ご要望・メッセージ</label>
          {isWinterPerk && (
            <div style={{margin:"0 0 10px", padding:"12px 14px", background:"#FFF0F5", border:"1px solid #E6729C", borderRadius:12, fontSize:13, lineHeight:1.8}}>
              <strong style={{color:"#9B365D"}}>🎁 12月限定「選べる冬の特典」</strong>
              <p style={{margin:"4px 0 0"}}>
                12月ご利用の方は、次の3つから<b>1つ</b>お選びいただけます（1予約につき1つ）。<br />
                {"① 有料ライト無料　"}
                {shootingUnavailable
                  ? <span style={{color:"#9CA3AF"}}><s>② 撮影サービス1時間無料</s>（この日は受付終了）</span>
                  : "② 撮影サービス1時間無料"}
                {"　③ 次回1,000円OFF"}
              </p>
              {shootingUnavailable ? (
                <p style={{margin:"6px 0 0"}}>
                  撮影サービスは1日1組様限定のため、この日は②をお選びいただけません。<br />
                  <b style={{color:"#9B365D"}}>①または③のご希望の特典を下の欄にご記入ください。</b>
                </p>
              ) : (
                <p style={{margin:"6px 0 0"}}>
                  <b style={{color:"#9B365D"}}>①③をご希望の方：</b>ご希望の特典を下の欄にご記入ください。<br />
                  <b style={{color:"#9B365D"}}>②をご希望の方：</b>上の撮影サービス欄で写真（1h〜3h）を選び、クーポンコード<b>「WINTER2026」</b>を入力して「適用する」を押してください（4,000円引き）。
                </p>
              )}
            </div>
          )}
          <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder={isWinterPerk ? "例）冬の特典：有料ライト無料 希望" : "撮影サービスの詳細、商用利用について、など"} />
        </div>

        {isLargeGroup && (
          <div className="terms-check large-group-check">
            <p><b>9名以上でご利用の方へ</b><br />
              大人数でのご利用のため、次の点をご了承ください。</p>
            <ul>
              <li>更衣室が混み合い、着替えやメイクに時間がかかります。</li>
              <li>1人あたりの撮影時間が短くなります。ブースは譲り合ってご利用ください。</li>
              <li>予約代表者は、当日来店する全員に利用規約の内容を周知してください。</li>
            </ul>
            <label>
              <input type="checkbox" checked={largeGroupAgreed} onChange={e => setLargeGroupAgreed(e.target.checked)} />
              <span>上記の大人数利用の注意点を確認し、了承しました。</span>
            </label>
          </div>
        )}

        <div className="terms-check">
          <label>
            <input
              type="checkbox"
              checked={agreed}
              onChange={e => setAgreed(e.target.checked)}
            />
            <span>
              <a href="terms.html?v=header-v70" target="_blank" rel="noopener noreferrer">利用規約・キャンセル規定</a>を確認しました。
            </span>
          </label>
          <p>ご予約前に、利用時間・更衣・靴養生・動画撮影・未成年利用・キャンセル料について必ずご確認ください。</p>
        </div>

        <button className="submit-btn" type="submit" disabled={!canSubmit || submitting}>
          この内容を確認する →
        </button>
      </form>

      {confirmOpen && (
        <div className="booking-confirm-overlay" role="dialog" aria-modal="true" aria-labelledby="booking-confirm-title">
          <div className="booking-confirm-modal">
            <button type="button" className="booking-confirm-close" onClick={() => !submitting && setConfirmOpen(false)} aria-label="閉じる">×</button>
            <h3 id="booking-confirm-title">ご予約内容の確認</h3>
            <p className="booking-confirm-lead">内容をご確認のうえ、「予約を確定する」を押してください。</p>
            <dl className="booking-confirm-list">
              <div><dt>利用日時</dt><dd>{selectedDate.getFullYear()}年{selectedDate.getMonth()+1}月{selectedDate.getDate()}日（{["日","月","火","水","木","金","土"][selectedDate.getDay()]}）<br />{time}〜{addHours(time, planHours[plan])}</dd></div>
              <div><dt>プラン</dt><dd>{selectedPlan.label}</dd></div>
              <div><dt>利用ブース</dt><dd>{isPrivatePlan(plan) ? "全ブース（完全貸切）" : boothLabels.join("・")}</dd></div>
              <div><dt>利用人数</dt><dd>{people}名</dd></div>
              {isLargeGroup && <div><dt>追加人数料金</dt><dd>¥{extraPeopleFee.toLocaleString()}（9人目から1名¥3,000 × {people - 8}名）</dd></div>}
              <div><dt>撮影サービス</dt><dd>{selectedShooting.label}</dd></div>
              {couponStatus.state === "valid" && <div><dt>クーポン</dt><dd>{couponStatus.name}<br /><span className="coupon-confirm-discount">−¥{couponDiscount.toLocaleString()}</span></dd></div>}
              {useNextDiscount && <div><dt>次回割引</dt><dd>{nextDiscount.name}<br /><span className="coupon-confirm-discount">−¥{nextDiscountAmount.toLocaleString()}</span></dd></div>}
              <div className="booking-confirm-total"><dt>料金合計</dt><dd>¥{totalPrice.toLocaleString()}<small>（当日現金払い）</small></dd></div>
              <div><dt>お名前</dt><dd>{name}（{kana}）</dd></div>
              <div><dt>年齢</dt><dd>{age}歳</dd></div>
              <div><dt>未成年者利用</dt><dd>{groupHasMinor ? "あり（同意書をメールに添付）" : "なし"}</dd></div>
              <div><dt>メール</dt><dd>{email}</dd></div>
              <div><dt>電話番号</dt><dd>{phone}</dd></div>
              <div><dt>XアカウントID</dt><dd>{xAccount}</dd></div>
              <div><dt>ご要望</dt><dd>{note || "なし"}</dd></div>
            </dl>
            <div className="booking-confirm-actions">
              <button type="button" className="booking-confirm-edit" onClick={() => setConfirmOpen(false)} disabled={submitting}>内容を修正する</button>
              <button type="button" className="booking-confirm-submit" onClick={confirmBooking} disabled={submitting}>{submitting ? "送信中..." : "予約を確定する"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const GAS_URL = "https://script.google.com/macros/s/AKfycbwMgqOZ9UPToOs1cxnccF73u9d9Xo7uJNuxOzGQPVH99kQUGSO99ySV4zrFwZNqomM8Nw/exec";
window.GAS_URL = GAS_URL;

function Booking() {
  const [selectedDate, setSelectedDate] = useState2(null);
  const [bookings, setBookings] = useState2([]);
  const [holidays, setHolidays] = useState2([]);
  const [closedDays, setClosedDays] = useState2([]);
  const [loading, setLoading] = useState2(true);
  const [toast, setToast] = useState2(null);

  // GASから予約データを取得
  const fetchBookings = async () => {
    try {
      const res = await fetch(GAS_URL + "?t=" + Date.now());
      const data = await res.json();
      if (data.bookings) {
        // スプレッドシートのヘッダー名をJSのキーに変換
        const mapped = data.bookings.map(b => {
          // 時刻を09:00形式に正規化（スプレッドシートが9:00:00で返す場合に対応）
          let rawTime = String(b["開始時刻"] || "");
          if (rawTime.includes(":")) {
            const parts = rawTime.split(":");
            rawTime = String(parts[0]).padStart(2, "0") + ":" + String(parts[1]).padStart(2, "0");
          }
          return {
            id: b["予約ID"],
            date: String(b["日付"]).slice(0, 10), // 日付も念のため正規化
            time: rawTime,
            plan: b["プランコード"] || b["プラン"],
            booths: String(b["選択ブース"] || "").split(",").map(v => v.trim()).filter(Boolean),
            people: b["人数"],
            name: b["お名前"],
            kana: b["フリガナ"],
            age: b["年齢"],
            email: b["メールアドレス"],
            phone: b["電話番号"],
            note: b["メモ"],
            shooting: b["撮影サービスコード"] || (b["撮影サービス"] && b["撮影サービス"] !== "希望なし" ? "reserved" : "none"),
            submittedAt: b["送信日時"],
          };
        });
        setBookings(mapped);
      }
      if (data.holidays) {
        setHolidays(data.holidays);
      }
      if (data.closedDays) {
        setClosedDays(data.closedDays);
      }
    } catch(err) {
      console.error("予約データの取得に失敗しました", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect2(() => {
    fetchBookings();
  }, []);

  const onBooked = (b) => {
    setBookings(prev => [...prev, b]);
    setToast(b);
    setSelectedDate(null);
    setTimeout(() => setToast(null), 5000);
    // 5秒後に最新データを再取得
    setTimeout(() => fetchBookings(), 5000);
  };

  return (
    <section id="booking">
      <div className="wrap">
        <div className="sec-head">
          <div className="kicker">— Booking —</div>
          <h2>ご予約</h2>
          <p>カレンダーから日付を選んで、<br />フォームに必要事項をご記入ください。</p>
        </div>
        {loading ? (
          <div style={{textAlign:"center", padding:"40px", opacity:0.5}}>予約状況を読み込み中...</div>
        ) : (
          <div className="booking-layout">
            <Calendar selectedDate={selectedDate} onSelect={setSelectedDate} bookings={bookings} holidays={holidays} closedDays={closedDays} />
            <BookingForm selectedDate={selectedDate} onBooked={onBooked} bookings={bookings} holidays={holidays} />
          </div>
        )}
      </div>

      <div className={`toast ${toast?"show":""}`}>
        <span className="check">✓</span>
        {toast && <span>予約を受付しました ({toast.id})</span>}
      </div>
    </section>
  );
}

// ───────── FLOW ─────────
function Flow() {
  return (
    <section id="flow">
      <div className="wrap">
        <div className="sec-head">
          <div className="kicker">— How it works —</div>
          <h2>ご利用の流れ</h2>
        </div>
        <div className="flow-grid">
          {FLOW.map((f, i) => (
            <div key={i} className="flow-step">
              <h4>{f.t}</h4>
              <p>{f.p}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ───────── FAQ ─────────
function FAQ() {
  const [open, setOpen] = useState2(0);
  return (
    <section id="faq">
      <div className="wrap">
        <div className="sec-head">
          <div className="kicker">— FAQ —</div>
          <h2>よくあるご質問</h2>
        </div>
        <div className="faq-list">
          {FAQS.map((f, i) => (
            <React.Fragment key={i}>
              {(i === 0 || FAQS[i-1].c !== f.c) && <h3 className="faq-cat">{f.c}</h3>}
              <div className={`faq-item ${open===i?"open":""}`}>
                <button className="faq-q" aria-expanded={open===i} onClick={() => setOpen(open===i?-1:i)}>
                  <span><span className="q-mark">Q.</span>{f.q}</span>
                  <span className="q-toggle" aria-hidden="true">+</span>
                </button>
                <div className="faq-a">
                  <div className="inner">{f.a}</div>
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>
        <div className="line-contact-card">
          <div>
            <strong>ご質問・お問い合わせ</strong>
            <p>お問い合わせは公式LINEからのご連絡が最も早く返信できます。ご予約前の確認やご不明点も、お気軽にご相談ください。</p>
          </div>
          <a href="https://lin.ee/xu4F3wW" target="_blank" rel="noopener noreferrer" className="line-contact-btn">公式LINEで問い合わせる</a>
        </div>
      </div>
    </section>
  );
}

// ───────── FIRST VISIT GUIDE ─────────
function GuideTeaser() {
  return (
    <section id="guide">
      <div className="wrap">
        <a href="guide.html" className="guide-teaser">
          <div className="guide-teaser-copy">
            <div className="kicker">— First Visit Guide —</div>
            <h2>初めてご利用の方へ</h2>
            <p>外観・アクセス・フロアマップ・貸出機材など、<br className="guide-pc-break" />ご来店前に役立つ情報をご案内します。</p>
            <span className="guide-teaser-link">ご利用ガイドを見る <b>→</b></span>
          </div>
          <div className="guide-teaser-icons" aria-hidden="true">
            <span><i>⌖</i><small>ACCESS</small></span>
            <span><i>⌂</i><small>FLOOR MAP</small></span>
            <span><i>✦</i><small>EQUIPMENT</small></span>
          </div>
        </a>
      </div>
    </section>
  );
}

// ───────── ACCESS ─────────
function Access() {
  return (
    <section id="access">
      <div className="wrap">
        <div className="sec-head">
          <div className="kicker">— Access —</div>
          <h2>アクセス</h2>
        </div>
        <div className="access-grid">
          <div className="access-map">
            <iframe title="もりすくスタジオの地図"
              src="https://maps.google.com/maps?q=香川県高松市一宮町151-1&output=embed&hl=ja"
              width="100%" height="100%" style={{border:0, borderRadius:16}} allowFullScreen loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            ></iframe>
          </div>
          <div className="access-details">
            <h3>もりすくスタジオ</h3>
            <div className="studio-sub">morisuku studio</div>
            <div className="access-table">
              <div className="access-row"><span className="k">ADDRESS</span><span>〒761-8084<br />香川県高松市一宮町151-1</span></div>
              <div className="access-row"><span className="k">ACCESS</span><span>琴電空港通り駅から徒歩7分<br />高松西ICから約4km<br />駐車場8台あり</span></div>
              <div className="access-row"><span className="k">HOURS</span><span>平日 09:00 – 22:30<br />土日祝 09:00 – 19:30<br />完全予約制・不定休</span></div>
              <div className="access-row"><span className="k">FACILITY</span><span>5ブース・更衣室2部屋<br /><a href="guide.html#equipment">無料の貸出機材あり →</a></span></div>
              <div className="access-row"><span className="k">PAYMENT</span><span>ご利用当日に現金払い</span></div>
              <div className="access-row"><span className="k">OPEN</span><span>2026年8月1日 OPEN</span></div>
              <div className="access-row"><span className="k">CONTACT</span><span><a href="mailto:info@morisuku-studio.com">info@morisuku-studio.com</a><br /><a href="https://lin.ee/xu4F3wW" target="_blank" rel="noopener noreferrer">公式LINE（返信が最も早いです）</a></span></div>
            </div>
            <a href="#booking" className="btn btn-pink">今すぐ予約する →</a>
          </div>
        </div>
      </div>
    </section>
  );
}

// ───────── SNS ─────────
function SNS() {
  const galleryImages = Array.from({length:12}, (_, i) => `assets/gallery/gallery${i + 1}.webp`);
  const [activeImage, setActiveImage] = useState2(null);

  useEffect2(() => {
    if (activeImage === null) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") setActiveImage(null);
      if (event.key === "ArrowLeft") setActiveImage(i => (i + galleryImages.length - 1) % galleryImages.length);
      if (event.key === "ArrowRight") setActiveImage(i => (i + 1) % galleryImages.length);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeImage]);

  const showPrevious = () => setActiveImage(i => (i + galleryImages.length - 1) % galleryImages.length);
  const showNext = () => setActiveImage(i => (i + 1) % galleryImages.length);

  return (
    <section id="sns">
      <div className="wrap">
        <div className="sec-head">
          <div className="kicker">— Gallery · SNS —</div>
          <h2>#もりすくスタジオ</h2>
          <p>Instagram・X で最新の撮影事例を発信中です。</p>
        </div>
        <div style={{display:"flex", flexWrap:"wrap", gap:14, justifyContent:"center", marginBottom: 12}}>
          <a href="https://www.instagram.com/morisuku_studio/" target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{fontSize:13}}>Instagram @morisuku_studio</a>
          <a href="https://x.com/morisuku_studio" target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{fontSize:13}}>X @morisuku_studio</a>
        </div>
        <div className="sns-grid">
          {galleryImages.map((src, i) => (
            <button key={src} type="button" className="sns-cell" onClick={() => setActiveImage(i)} aria-label={`写真${i + 1}を拡大表示`}>
              <img src={src.replace("assets/gallery/", "assets/thumbs/")} alt={`もりすくスタジオでのコスプレ撮影事例 ${i + 1}`} loading="lazy" />
            </button>
          ))}
        </div>
      </div>
      {activeImage !== null && (
        <div className="gallery-lightbox" role="dialog" aria-modal="true" aria-label="写真の拡大表示" onClick={() => setActiveImage(null)}>
          <button type="button" className="gallery-close" aria-label="閉じる" onClick={() => setActiveImage(null)}>×</button>
          <button type="button" className="gallery-nav gallery-prev" aria-label="前の写真" onClick={(event) => { event.stopPropagation(); showPrevious(); }}>‹</button>
          <div className="gallery-lightbox-inner" onClick={(event) => event.stopPropagation()}>
            <img src={galleryImages[activeImage]} alt={`もりすくスタジオ 撮影事例 ${activeImage + 1}`} />
            <span>{activeImage + 1} / {galleryImages.length}</span>
          </div>
          <button type="button" className="gallery-nav gallery-next" aria-label="次の写真" onClick={(event) => { event.stopPropagation(); showNext(); }}>›</button>
        </div>
      )}
    </section>
  );
}

// ───────── FOOTER ─────────
function Footer() {
  return (
    <footer>
      <div className="footer-inner">
        <div>
          <div className="footer-logo">
            <img src="assets/Logo_square512.png" alt="" />
            <span>もりすくスタジオ</span>
          </div>
          <div className="footer-tag">〒761-8084 香川県高松市一宮町151-1<br />2026年8月1日オープン</div>
          <div style={{marginTop: 20, fontSize: 11, opacity: 0.6}}>
            <a href="privacy.html" style={{color:"inherit"}}>プライバシーポリシー</a>
            {" · "}
            <a href="tokutei.html" style={{color:"inherit"}}>特定商取引法に基づく表記</a>
            {" · "}
            <a href="terms.html?v=header-v70" style={{color:"inherit"}}>利用規約</a>
          </div>
        </div>
        <div className="footer-col">
          <h5>BOOTHS</h5>
          <ul>
            {BOOTHS.map(b => <li key={b.id}><a href="#booths">{b.name}</a></li>)}
          </ul>
        </div>
        <div className="footer-col">
          <h5>MENU</h5>
          <ul>
            <li><a href="#pricing">料金・プラン</a></li>
            <li><a href="#flow">ご利用の流れ</a></li>
            <li><a href="#faq">よくある質問</a></li>
            <li><a href="guide.html">ご利用ガイド</a></li>
            <li><a href="#access">アクセス</a></li>
            <li><a href="#booking">ご予約</a></li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>CONTACT</h5>
          <ul>
            <li><a href="mailto:info@morisuku-studio.com" style={{color:"inherit"}}>info@morisuku-studio.com</a></li>
            <li><a href="https://lin.ee/xu4F3wW" target="_blank" rel="noopener noreferrer" style={{color:"inherit"}}>公式LINE（お問い合わせ）</a></li>
            <li><a href="https://www.instagram.com/morisuku_studio/" target="_blank" rel="noopener noreferrer" style={{color:"inherit"}}>Instagram @morisuku_studio</a></li>
            <li><a href="https://x.com/morisuku_studio" target="_blank" rel="noopener noreferrer" style={{color:"inherit"}}>X @morisuku_studio</a></li>
          </ul>
        </div>
      </div>
      <div className="footer-copy">
        <span>© 2026 morisuku studio. All rights reserved.</span>
        <span>Kagawa, Japan</span>
      </div>
    </footer>
  );
}

window.Booking = Booking;
window.Flow = Flow;
window.FAQ = FAQ;
window.GuideTeaser = GuideTeaser;
window.Access = Access;
window.SNS = SNS;
window.Footer = Footer;
