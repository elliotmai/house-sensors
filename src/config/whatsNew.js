/**
 * End-user "What's New" entries — NEWEST FIRST.
 *
 * When you ship user-facing changes, bump `version` (use today's date as
 * YYYY.MM.DD) and add a new entry at the top with plain-language, benefit-focused
 * bullets. The next time each person opens the app, the popup shows every entry
 * newer than what their device last saw — so if several releases stacked up
 * between visits, they see them all at once (tracked per-device in localStorage).
 *
 * Skip adding an entry when a release has nothing a user would notice
 * (refactors, config, infra) — the popup only fires when a newer `version` appears.
 */
export const WHATS_NEW = [
  {
    version: '2026.12.23.5',
    date: 'December 2026',
    items: [
      '✨ Trends, Stats, Logs and Settings now look and move like Home, with light cards and clearer charts.',
    ],
  },
  {
    version: '2026.12.23.4',
    date: 'December 2026',
    items: [
      '🧹 Overview is now one simple view. How the house is doing and its average sit above your sensor cards, and Map (with replay) is one tap away.',
    ],
  },
  {
    version: '2026.12.23.3',
    date: 'December 2026',
    items: [
      '👆 Tap any sensor or room and it grows into a closer view, with its recent history, lows and highs, and comfort range. Close it with the button, a tap outside, or the Escape key.',
      '📈 Point or drag along the history line to read any moment. Sensor cards now open this view, and “Open in Trends” inside it shows the full chart.',
    ],
  },
  {
    version: '2026.12.23.2',
    date: 'December 2026',
    items: [
      '✨ Overview now eases into place when it opens, and readings glide to their new values.',
      '❄️ Rooms outside their comfort range gently glow and their icons move, a little more the further out they are. A pulsing dot shows the readings are current.',
    ],
  },
  {
    version: '2026.12.23.1',
    date: 'December 2026',
    items: [
      '🌡️ Sensor cards are now filled by temperature: teal when a room is too cold, rust when it is too warm, and stronger the further it is from its comfort range. Comfortable rooms stay quiet.',
      '🏠 Overview now lines up every room on one temperature scale, next to your comfort range and the temperature outside.',
      '🌤️ The Outside panel shows the last 24 hours, with the low and the high.',
    ],
  },
  {
    version: '2026.12.23',
    date: 'December 2026',
    items: [
      '✨ Overview has a bold new look. It opens with the house in one sentence, the average temperature, and your coldest and warmest rooms. Tap either one for its details.',
      '🌡️ Each sensor card now shows how far the reading is from its comfort range, the last 24 hours as a line, and whether it is rising or falling.',
      '👆 On a phone you can scroll right over the sensor cards. To rearrange them, drag the grip in the corner of a card.',
      '📡 If the app can’t reach your sensors, it now says so, keeps the last readings on screen, and gives you a Try again button.',
    ],
  },
  {
    version: '2026.12.22',
    date: 'December 2026',
    items: [
      '✨ A cleaner, steadier look: every bottom tab now shows its name, text is easier to read, buttons are bigger to tap, and the focus outline shows when you use a keyboard.',
      '🗺️ Overview now opens with a map of the house. Each room glows warm or cool by its temperature, the pool sits beside it, and the sky shows the outside weather. Tap a room for its last 24 hours and its comfort range, or switch to List for the same rooms as rows.',
      '⏪ Drag the bar under the map to replay the last week, room by room, and press Live to come back to now.',
      '🎯 Every room has its own comfort range. Set it on the room, or set the house and pool defaults in Settings. A default change tells you how many rooms follow it and how many keep their own, and Undo puts it back.',
      '📈 Trends shades each visible sensor’s comfort range in that sensor’s colour, and adds a 24-hour strip showing which hours ran warm or cold.',
      '📊 Stats shows how much of the last week each room spent in its range, and your best and worst day.',
      '🧾 Logs: tap a level or a time range to filter, search several words at once, open a line to read all of it, and copy a line to send to someone.',
    ],
  },
  {
    version: '2026.12.07',
    date: 'December 2026',
    items: [
      '📱 Fixed: on a phone the page could wiggle sideways. It now stays put and fits the screen.',
    ],
  },
  {
    version: '2026.12.03',
    date: 'December 2026',
    items: [
      '🌡️ A sensor that fails to read no longer shows up as 32° (0 °C) or a wild number like -330°. Overview shows no reading for that sensor instead, and Trends and Stats skip it, so charts, lows and records only use real readings.',
      '🌦️ When the weather service has a gap, the outdoor line on Trends and the outdoor averages skip it instead of dipping toward -100°.',
    ],
  },
  {
    version: '2026.12.02.1',
    date: 'December 2026',
    items: [
      '🏠 Inside Hive on a laptop, the menu runs along the top instead of a second side menu next to Hive’s.',
    ],
  },
  {
    version: '2026.12.02',
    date: 'December 2026',
    items: [
      '🏠 The app is now called House Sensors, at sensors.flyingdoublemranch.com. The old pool address and bookmarks still bring you here.',
      '📈 Tap a temperature card on Overview to open its chart in Trends, showing just that reading next to the outdoor temperature. Dragging still rearranges the cards.',
      '🔕 Phone alerts for a sensor going quiet now only come from sensors you have switched on. A sensor you turned off in Settings stays silent, and so does an old one switched back on that never started reporting.',
      '🏠 Inside Hive, the app now shows one header instead of two. The Hive button sits at the left of the top bar: tap it to go back to Hive’s home screen, or hold it (right-click on a laptop) for Hive’s menu.',
      '🖥️ On a laptop or a landscape tablet, a side menu replaces the bottom tabs and the sensor cards grow into a grid beside the weather.',
    ],
  },
  {
    version: '2026.09.03',
    date: 'September 2026',
    items: [
      '🚫 Sensors you switch off in Settings no longer count toward anything you see. The Stats page was still mixing them into every figure it showed — hottest and coldest day, biggest swing, devices seen, room comparison, min/avg/max, all-time records, reliability and the sensor timeline. A neighbor’s stray thermometer can no longer skew your records.',
      '⚠️ The “no sensor has reported” warning is no longer silenced by a sensor you’ve disabled. A switched-off sensor that keeps transmitting used to count as “something is reporting” and hide a real outage of the sensors you actually watch — and it could make the “quiet for…” time look shorter than it was.',
      '⬇️ Your exports still include the disabled sensors, so nothing is lost — they now carry an “Enabled” column (and a marked column heading on the Trends export) so you can tell the two apart, or filter them out, in a spreadsheet.',
      '⚙️ Settings still lists every sensor, enabled or not, and nothing is deleted — switch one back on and all of its readings, records and history return.',
    ],
  },
  {
    version: '2026.08.31.1',
    date: 'August 2026',
    items: [
      '✅ The Device screen no longer cries wolf. “Restart Monitor” used to warn that the monitor had stopped looping whenever a request went unanswered — including when the monitor simply restarted on its own first, which is the normal case. It now tells those apart, and says which one you’re looking at.',
      '🔎 When a command goes unanswered, the app now checks whether readings are still arriving before blaming the Pi — so it can point at the real problem: the Pi being off, or the monitor running but unable to read commands (which it now records in the logs instead of failing silently).',
    ],
  },
  {
    version: '2026.08.31',
    date: 'August 2026',
    items: [
      '⬇️ You can now export your data. Every screen has an “Export” button that saves what you’re looking at as a CSV (for spreadsheets) or JSON (for scripts) — the readings behind the chart window you’re viewing, the stats summary, your filtered logs, the current snapshot, or your sensor list.',
    ],
  },
  {
    version: '2026.08.26',
    date: 'August 2026',
    items: [
      '🔌 New “Reset Receiver (USB)” button — the software version of unplugging and replugging the sensor dongle, so a stuck receiver no longer means a trip to the Pi. It tells you which step fixed it.',
      '🩺 When the receiver goes deaf, the Pi now resets the dongle itself instead of just restarting — and if the dongle is fine but nothing is being heard, it says to check the antenna and sensors rather than sending you out to replug it.',
    ],
  },
  {
    version: '2026.08.21',
    date: 'August 2026',
    items: [
      '⚠️ The app now warns you when the Pi is online but no sensor has reported — previously that looked completely normal, because the Pi keeps sending weather and heartbeats either way.',
      '🛠️ Fixed a bug that could silently discard every wireless sensor reading, and the Pi now reports why readings stopped (receiver dead vs. sensors quiet).',
      '🔄 “Restart Monitor” now shows whether the Pi actually picked the request up — and warns you when it never did.',
    ],
  },
  {
    version: '2026.07.26',
    date: 'July 2026',
    items: [
      '🐛 Spot a bug or have an idea? There’s now a “Report a bug or request a feature” link in the footer.',
    ],
  },
];
