// Offline quick check-in. Shown by the service worker when the app can't load. Writes to the same
// on-device IndexedDB queue the app uses (tagged with the account last signed in on this device);
// the app sends it when it is next opened online. Nothing here is sent anywhere else.
(function () {
  var uid = null, units = {};
  try { uid = localStorage.getItem("ou-last-user"); units = JSON.parse(localStorage.getItem("ou-units") || "{}"); } catch (e) {}
  if (!uid || !window.indexedDB) return;
  var f = document.getElementById("f");
  f.style.display = "block";
  document.getElementById("msg").textContent = "Your pages need a connection, but you can still record a quick check-in.";
  if (units.weight) document.querySelectorAll(".wu").forEach(function (n) { n.textContent = units.weight; });
  if (units.volume) document.querySelectorAll(".vu").forEach(function (n) { n.textContent = units.volume; });
  var now = new Date(), pad = function (n) { return String(n).padStart(2, "0"); };
  document.getElementById("date").value = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  document.getElementById("time").value = pad(now.getHours()) + ":" + pad(now.getMinutes());
  var FIELDS = ["weight", "systolic", "diastolic", "glucose", "ketones", "water", "notes"];
  f.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = document.getElementById("e"); err.textContent = "";
    var values = {}, n = 0;
    FIELDS.forEach(function (k) { var v = document.getElementById(k).value.trim(); if (v) { values[k] = v; n++; } });
    if (!n) { err.textContent = "Enter at least one value."; return; }
    if ((values.systolic && !values.diastolic) || (!values.systolic && values.diastolic)) { err.textContent = "Enter both blood pressure numbers."; return; }
    var a = new Uint8Array(16); crypto.getRandomValues(a);
    var id = Array.prototype.map.call(a, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    var date = document.getElementById("date").value, time = document.getElementById("time").value;
    var item = { clientId: id, userId: uid, payload: { clientId: id, date: date, time: time, values: values, confirmUnusual: true }, createdAt: Date.now(), status: "pending", label: Object.keys(values).join(", ") };
    var r = indexedDB.open("ou-offline", 1);
    r.onupgradeneeded = function () { r.result.createObjectStore("checkins", { keyPath: "clientId" }); };
    r.onerror = function () { err.textContent = "This phone couldn't save it. Try again when you're online."; };
    r.onsuccess = function () {
      var t = r.result.transaction("checkins", "readwrite");
      t.objectStore("checkins").put(item);
      t.oncomplete = function () { f.reset(); f.style.display = "none"; document.getElementById("ok").style.display = "block"; };
      t.onerror = r.onerror;
    };
  });
})();
