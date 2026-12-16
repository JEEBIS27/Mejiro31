# Mejiro31 Configurator

[Home](../README_EN.md) · [日本語](CONFIGURATOR.md)

## Update the firmware

1. Export a JSON backup if you have saved settings.
2. Open the [Firmware page](https://jeebis27.github.io/Mejiro31/?lang=en#firmware) and select **Download UF2** for the English firmware. The download starts with the QWERTY layout.
3. Hold the PCB's BOOT button while connecting it by USB. Copy the UF2 to the RPI-RP2 drive.
4. Reconnect the keyboard in normal mode.

## Edit and save settings

1. Open the [Configurator](https://jeebis27.github.io/Mejiro31/?lang=en) in a desktop browser with WebHID support, such as Chrome or Edge, and connect the keyboard.
2. Select a key to edit Tap or Hold. Select a small button between keys to edit the output of that fixed two-key combination.
3. Use keyboard settings to choose an alternate layout and adjust timing where supported. Displayed assignments are the keys before layout conversion.
4. If the keyboard is locked, select the unlock control and hold both outer keys on the top row.
5. Save your settings to the keyboard. If it disconnects during saving, reconnect it and read back the settings.

Under Keyboard settings, turn on **Use Henkan/Muhenkan for IME switching** and save to send Non-Convert from Eisu and Convert from Kana. The switch defaults to off on both supported QMK (Vial) and RMK firmware. Each key still selects its English or Japanese layout on the keyboard.

You can edit offline and export a JSON backup. Import backups from the same firmware profile as the connected keyboard.

## Input testing

The Input test page shows key events received by the browser and uses OS-specific modifier names.

Choose automatic, light, or dark appearance under **Site settings → Appearance**.

## RMK firmware

Download the current RMK UF2 from the **Firmware** page. Under **Previous versions**, choose QMK or RMK and select **Download** next to the version you need. For older releases, open **Choose layout** first. Export a JSON backup before flashing. Connect the keyboard to edit its settings. Under **Keyboard settings**, choose the operating system for shortcuts independently of the JIS or US layout. You can use the OS detected by your browser. The supported media keys are mute, volume up and down, previous and next track, play/pause, and brightness up and down.

On the Japanese profile, the built-in Mejiro engine can repeat a stroke when you tap it twice and hold the second press. Repeat defaults to off, with a 200 ms delay and a 30 ms interval. Configure external Plover repeat on the host.

RMK saves the settings, keymap, and dictionary together. If the keyboard disconnects during a save, reconnect and read the settings back.

## Connection problems

If the browser reports “Failed to open the device,” close Vial, VIA, and other connected browser tabs, then reconnect. On Linux, see the [Vial udev setup instructions](https://get.vial.today/manual/linux-udev.html).
