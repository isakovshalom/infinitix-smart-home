// A/C card strings (he / en / ru).  Same key set in all three languages (checked by tests/js/climate.test.mjs).

const he = {
  ac_on: "פועל", ac_st_off: "כבוי", ac_st_unavailable: "לא זמין", ac_st_idle: "ממתין",
  ac_m_cool: "קירור", ac_m_heat: "חימום", ac_m_dry: "ייבוש", ac_m_fan_only: "מאוורר", ac_m_auto: "אוטו", ac_m_heat_cool: "אוטו",
  ac_target: "טמפרטורה נבחרת", ac_room: "טמפרטורת החדר", ac_room_line: "{n} טמפרטורה בחדר", ac_fan_speed: "מהירות מאוורר", ac_mode_title: "מצב פעולה",
  ac_fan_auto: "אוטו", ac_fan_low: "נמוך", ac_fan_medium: "בינוני", ac_fan_high: "גבוה", ac_fan_quiet: "שקט", ac_fan_turbo: "טורבו",
  ac_fan_medium_low: "בינוני נמוך", ac_fan_medium_high: "בינוני גבוה", ac_fan_middle_low: "בינוני נמוך", ac_fan_middle_high: "בינוני גבוה",
  ac_fan_off: "כבוי", ac_fan_on: "פועל", ac_fan_focus: "ממוקד", ac_fan_diffuse: "מפוזר",
  ac_ban_cool: "מקרר את החדר", ac_ban_heat: "מחמם את החדר", ac_ban_dry: "מייבש את האוויר", ac_ban_fan: "מאוורר את החדר", ac_ban_auto: "מצב אוטומטי", ac_ban_idle: "ממתין", ac_ban_off: "כבוי",
  ac_power: "הפעלה וכיבוי", ac_plus: "הגברת טמפרטורה", ac_minus: "הפחתת טמפרטורה", ac_dial: "טמפרטורת יעד",
  ac_more: "עוד אפשרויות", ac_swing: "תנועת להבים", ac_preset: "מצב מוכן",
  ac_range: "טווח יעד", ac_unavail_msg: "המזגן לא זמין כרגע", ac_retry: "ניסיון חוזר", ac_no_target: "אין טמפרטורת יעד", ac_none: "לא נבחר",
};
const en = {
  ac_on: "On", ac_st_off: "Off", ac_st_unavailable: "Unavailable", ac_st_idle: "Standby",
  ac_m_cool: "Cool", ac_m_heat: "Heat", ac_m_dry: "Dry", ac_m_fan_only: "Fan", ac_m_auto: "Auto", ac_m_heat_cool: "Auto",
  ac_target: "Set temperature", ac_room: "Room temperature", ac_room_line: "{n} room temperature", ac_fan_speed: "Fan speed", ac_mode_title: "Mode",
  ac_fan_auto: "Auto", ac_fan_low: "Low", ac_fan_medium: "Medium", ac_fan_high: "High", ac_fan_quiet: "Quiet", ac_fan_turbo: "Turbo",
  ac_fan_medium_low: "Medium low", ac_fan_medium_high: "Medium high", ac_fan_middle_low: "Medium low", ac_fan_middle_high: "Medium high",
  ac_fan_off: "Off", ac_fan_on: "On", ac_fan_focus: "Focus", ac_fan_diffuse: "Diffuse",
  ac_ban_cool: "Cooling the room", ac_ban_heat: "Heating the room", ac_ban_dry: "Drying the air", ac_ban_fan: "Fan running", ac_ban_auto: "Automatic mode", ac_ban_idle: "Standby", ac_ban_off: "Off",
  ac_power: "Turn on or off", ac_plus: "Raise temperature", ac_minus: "Lower temperature", ac_dial: "Target temperature",
  ac_more: "More options", ac_swing: "Swing", ac_preset: "Preset",
  ac_range: "Target range", ac_unavail_msg: "The A/C is unavailable right now", ac_retry: "Try again", ac_no_target: "No target temperature", ac_none: "None",
};
const ru = {
  ac_on: "Включён", ac_st_off: "Выключен", ac_st_unavailable: "Недоступен", ac_st_idle: "Ожидание",
  ac_m_cool: "Охлаждение", ac_m_heat: "Обогрев", ac_m_dry: "Осушение", ac_m_fan_only: "Вентилятор", ac_m_auto: "Авто", ac_m_heat_cool: "Авто",
  ac_target: "Заданная температура", ac_room: "Температура в комнате", ac_room_line: "{n} температура в комнате", ac_fan_speed: "Скорость вентилятора", ac_mode_title: "Режим",
  ac_fan_auto: "Авто", ac_fan_low: "Низкая", ac_fan_medium: "Средняя", ac_fan_high: "Высокая", ac_fan_quiet: "Тихо", ac_fan_turbo: "Турбо",
  ac_fan_medium_low: "Ниже средней", ac_fan_medium_high: "Выше средней", ac_fan_middle_low: "Ниже средней", ac_fan_middle_high: "Выше средней",
  ac_fan_off: "Выкл.", ac_fan_on: "Вкл.", ac_fan_focus: "Узкий поток", ac_fan_diffuse: "Рассеянный",
  ac_ban_cool: "Охлаждает комнату", ac_ban_heat: "Обогревает комнату", ac_ban_dry: "Осушает воздух", ac_ban_fan: "Вентилятор работает", ac_ban_auto: "Автоматический режим", ac_ban_idle: "Ожидание", ac_ban_off: "Выключен",
  ac_power: "Включить или выключить", ac_plus: "Повысить температуру", ac_minus: "Понизить температуру", ac_dial: "Заданная температура",
  ac_more: "Ещё", ac_swing: "Качание", ac_preset: "Пресет",
  ac_range: "Диапазон", ac_unavail_msg: "Кондиционер сейчас недоступен", ac_retry: "Повторить", ac_no_target: "Нет заданной температуры", ac_none: "Нет",
};
export const CLIMATE_STRINGS = { he, en, ru };
