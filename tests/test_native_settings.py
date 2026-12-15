"""Pruebas que no requieren Bluetooth, Wi-Fi ni root."""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch, Mock

FILE = Path(__file__).resolve().parents[1] / "linux" / "reytv-native.py"
spec = importlib.util.spec_from_file_location("reytv_native", FILE)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class NativeTests(unittest.TestCase):
    def test_nm_escaped(self):
        self.assertEqual(mod._split_nm(r"*:Red\:2:80:WPA2"), ["*", "Red:2", "80", "WPA2"])

    def test_wifi_status(self):
        def fake(cmd, timeout=12):
            if "radio" in cmd:
                return "enabled\n"
            if "status" in cmd:
                return "wlp2s0:wifi:connected:MiCasa perfil\n"
            if "IP4.ADDRESS" in cmd:
                return "192.168.1.15/24\n"
            return "*:MiCasa:87:WPA2\n :Invitados:50:--\n"
        with patch.object(mod, "_run", side_effect=fake):
            s = mod.wifi_status()
            self.assertEqual(s["connected"], "MiCasa")
            self.assertEqual(s["interface"], "wlp2s0")
            self.assertEqual(s["ipv4"], "192.168.1.15")
            self.assertEqual(s["networks"][0]["name"], "MiCasa")

    def test_no_arbitrary_command_or_field(self):
        with self.assertRaises(mod.NativeError):
            mod.act("shell", {"command": "echo hi"})
        with self.assertRaises(mod.NativeError):
            mod.act("wifi_toggle", {"enabled": True, "extra": "oops"})
        with self.assertRaises(mod.NativeError):
            mod.act("bt_connect", {"address": "; touch /tmp/pwn"})

    def test_wifi_password_not_returned(self):
        with patch.object(mod, "_wifi_iface", return_value=("wlan0", "connected", "Home")), \
             patch.object(mod, "_run", return_value="ok") as run:
            self.assertEqual(mod.act("wifi_connect", {"ssid": "Home", "password": "MySecretPwd"})["ok"], True)
            self.assertNotIn("MySecretPwd", run.call_args.args[0])
            self.assertEqual(run.call_args.kwargs["stdin"], "MySecretPwd\n")
        with patch.object(mod, "_wifi_iface", return_value=("wlan0", "connected", "Home")), \
             patch.object(mod, "_run", side_effect=mod.NativeError("No autorizado")):
            with self.assertRaises(mod.NativeError):
                mod.act("wifi_connect", {"ssid": "Home", "password": "MySecretPwd"})

    def test_bluetooth_remembers_trust_bond_and_connected_separately(self):
        addr="AA:BB:CC:DD:EE:FF"
        def fake(command, timeout=12):
            if command[1]=="show":
                return "Controller AA:AA:AA:AA:AA:AA\n    Powered: yes\n"
            if command[1]=="devices":
                return f"Device {addr} BD Remote Control\n"
            if command[1]=="info":
                return f"Device {addr}\n    Connected: yes\n    Paired: no\n    Bonded: no\n    Trusted: yes\n    ServicesResolved: yes\n"
            raise AssertionError(command)
        with patch.object(mod.shutil,"which",return_value="/usr/bin/bluetoothctl"), patch.object(mod,"_run",side_effect=fake):
            result=mod.bluetooth_status()
        self.assertTrue(result["enabled"])
        remote=result["devices"][0]
        self.assertTrue(remote["connected"])
        self.assertFalse(remote["paired"])
        self.assertFalse(remote["bonded"])
        self.assertTrue(remote["trusted"])
        self.assertTrue(remote["services_resolved"])

    def test_bluetooth_independent_actions_do_not_change_blueZ_security(self):
        addr="AA:BB:CC:DD:EE:FF"
        with patch.object(mod,"_run",return_value="OK") as run:
            for action,command,timeout in [
                ("bt_connect","connect",24),
                ("bt_trust","trust",8),
                ("bt_untrust","untrust",8),
                ("bt_forget","remove",12)
            ]:
                mod.act(action,{"address":addr})
                run.assert_called_with(["bluetoothctl",command,addr],timeout)
            self.assertEqual(run.call_count,4)
        with patch.object(mod,"_run") as run:
            for bad in (";rm -rf /", "1", "AA:BB:CC:DD:EE:FF\n"):
                with self.assertRaises(mod.NativeError):
                    mod.act("bt_trust",{"address":bad})
            with self.assertRaises(mod.NativeError):
                mod.act("bt_forget",{"address":addr,"force":True})
            run.assert_not_called()

    def test_audio_outputs(self):
        listing='[{"name":"alsa.hdmi","description":"TV"},{"name":"--bad"}]'
        with patch.object(mod,"_run",side_effect=[listing,"alsa.hdmi\n",listing,"alsa.hdmi\n",""]) as run:
            self.assertEqual(mod.audio_outputs(),[{"id":"alsa.hdmi","label":"TV","active":True}])
            mod.act("sound_output",{"id":"alsa.hdmi"})
            run.assert_called_with(["pactl","set-default-sink","alsa.hdmi"],5)
        with patch.object(mod,"audio_outputs",return_value=[]), self.assertRaises(mod.NativeError):
            mod.act("sound_output",{"id":"--bad"})

    def test_power_requires_tv_confirmation(self):
        with patch.object(mod,"_run") as run, patch.dict(mod.os.environ,{"REYTV_TV_PID":"120"}):
            for action,confirmed in [("halt",True),("poweroff",1),("reboot",False)]:
                with self.assertRaises(mod.NativeError):
                    mod.act("power",{"action":action,"confirmed":confirmed})
            run.assert_not_called()
            mod.act("power",{"action":"reboot","confirmed":True})
            run.assert_called_once_with(["systemctl","--no-ask-password","reboot"],10)

    def test_sound_bounds(self):
        with self.assertRaises(mod.NativeError):
            mod.act("sound_volume", {"percent": 200})


if __name__ == "__main__":
    unittest.main()
