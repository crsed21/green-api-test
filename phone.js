"use strict";

(() => {
  const phone = typeof module !== "undefined" && module.exports
    ? require("./vendor/libphonenumber-js.min.js") : window.libphonenumber;

  function formatPhone(value, country) {
    const digits = value.replace(/[^0-9]/g, "");
    if (!digits) return { text: "", country };
    const code = phone.getCountryCallingCode(country);
    const international = value.trim().startsWith("+") || value.trim().startsWith("00");
    let number;
    if (international) number = `+${value.trim().startsWith("00") ? digits.slice(2) : digits}`;
    else {
      const parsed = phone.parsePhoneNumberFromString(digits, country);
      number = parsed?.isPossible() ? parsed.number : `+${code}${digits}`;
    }
    // Keep overlong input visible so validation can reject it, rather than truncating a recipient.
    const parsed = phone.parsePhoneNumberFromString(number);
    const selected = parsed?.country || country;
    if (number.startsWith("+7")) {
      const local = number.slice(2);
      let text = "+7";
      if (local) text += ` (${local.slice(0, 3)}`;
      if (local.length >= 3) text += ")";
      if (local.length > 3) text += ` ${local.slice(3, 6)}`;
      if (local.length > 6) text += ` ${local.slice(6, 8)}`;
      if (local.length > 8) text += ` ${local.slice(8)}`;
      return { text, country: selected };
    }
    return { text: new phone.AsYouType().input(number), country: selected };
  }

  function lengthError(value, country) {
    const parsed = phone.parsePhoneNumberFromString(value, country);
    const code = phone.getCountryCallingCode(country);
    if (parsed && parsed.countryCallingCode !== code) return "Проверьте код выбранной страны.";
    if (code === "7" && (!parsed || parsed.nationalNumber.length !== 10)) return "Введите 10 цифр после кода +7.";
    const reason = phone.validatePhoneNumberLength(value, country);
    if (!reason) return "";
    if (code === "7") return "Введите 10 цифр после кода +7.";
    if (reason === "TOO_LONG") return "В номере слишком много цифр для выбранной страны.";
    return "Введите полный номер допустимой длины для выбранной страны.";
  }

  function tooLong(value, country) {
    if (phone.getCountryCallingCode(country) === "7" && value.replace(/[^0-9]/g, "").length > 11) return true;
    return value.replace(/[^0-9]/g, "").length > 15 ||
      phone.validatePhoneNumberLength(value, country) === "TOO_LONG";
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { formatPhone, lengthError, tooLong };
    return;
  }
  window.phoneFields = { lengthError };

  const names = new Intl.DisplayNames(["ru"], { type: "region" });
  const countries = phone.getCountries().sort((a, b) => names.of(a).localeCompare(names.of(b), "ru"));
  document.querySelectorAll("[data-country-for]").forEach((select) => {
    const input = document.getElementById(select.dataset.countryFor);
    select.replaceChildren(...countries.map((country) => {
      const option = document.createElement("option");
      option.value = country;
      option.textContent = `${names.of(country)} (+${phone.getCountryCallingCode(country)})`;
      return option;
    }));
    select.value = "KZ";
    let previousCode = "7";
    let accepted = "";

    function format() {
      const before = input.value;
      const caret = input.selectionStart ?? before.length;
      const count = before.slice(0, caret).replace(/[^0-9]/g, "").length;
      const result = formatPhone(before, select.value);
      if (tooLong(result.text, result.country)) {
        input.value = accepted;
        input.setCustomValidity("Слишком много цифр. Проверьте номер перед отправкой.");
        input.reportValidity();
        return;
      }
      input.setCustomValidity("");
      const added = Math.max(0, result.text.replace(/[^0-9]/g, "").length - before.replace(/[^0-9]/g, "").length);
      input.value = result.text;
      accepted = result.text;
      select.value = result.country;
      previousCode = phone.getCountryCallingCode(select.value);
      select.dispatchEvent(new Event("country-sync"));
      let position = 0, seen = 0;
      while (position < result.text.length && seen < count + added) {
        if (/[0-9]/.test(result.text[position])) seen++;
        position++;
      }
      if (caret === before.length) position = result.text.length;
      input.setSelectionRange(position, position);
      input.placeholder = previousCode === "7" ? "+7 (***) *** ** **" : `+${previousCode} *** *** ****`;
    }
    input.addEventListener("input", format);
    input.addEventListener("blur", () => {
      input.setCustomValidity(input.value ? lengthError(input.value, select.value) : "");
      if (input.validationMessage) input.reportValidity();
    });
    input.addEventListener("beforeinput", (event) => {
      const start = input.selectionStart, end = input.selectionEnd;
      if (start !== end || !["deleteContentBackward", "deleteContentForward"].includes(event.inputType)) return;
      const backwards = event.inputType === "deleteContentBackward";
      let index = backwards ? start - 1 : start;
      if (index < 0 || index >= input.value.length || /[0-9]/.test(input.value[index])) return;
      while (index >= 0 && index < input.value.length && !/[0-9]/.test(input.value[index])) index += backwards ? -1 : 1;
      if (index < 0 || index >= input.value.length) return;
      event.preventDefault();
      input.value = input.value.slice(0, index) + input.value.slice(index + 1);
      input.setSelectionRange(index, index);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    select.addEventListener("change", () => {
      const digits = input.value.replace(/[^0-9]/g, "");
      const local = digits.startsWith(previousCode) ? digits.slice(previousCode.length) : digits;
      previousCode = phone.getCountryCallingCode(select.value);
      input.value = local ? `+${previousCode}${local}` : "";
      // A shared calling code does not override the country explicitly chosen by the user.
      const selected = select.value;
      if (tooLong(input.value, selected)) input.value = "";
      accepted = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      select.value = selected;
      select.dispatchEvent(new Event("country-sync"));
      input.placeholder = previousCode === "7" ? "+7 (***) *** ** **" : `+${previousCode} *** *** ****`;
    });
    document.getElementById("demo-mode").addEventListener("change", (event) => {
      select.disabled = event.target.checked;
    });
  });
})();
