"""Update voice, phone pairing and the dashboard without reinstalling the vault or agent.

Run with the installed voice Python from Setup.app, Pair a Phone or Update Voice.
Only those entry points may choose to install. Checking never starts a service,
generates an invitation, reads a HUD token, or enables remote networking.
"""
import hashlib
import http.client
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time


PAGE = "hud/cockpit/index.html"
LANE = "hud/cockpit/memory-lane.html"
# Known, unmodified Mac releases. The server stayed at 9e441d8 through c5a29ca.
# A cockpit is optional on an original installation.
SUPPORTED = {
    # New helper. Never replace a different, locally supplied module.
    "mac_actions.py": {None},
    "mac_pairing.py": {
        "b12a4251740680d624fa6126676b7edaf36228c2044e0cb61289216673d78744",  # 603c2fa
        None,
        "81a826250d713475d7f74b9d78aa0985fdaf2dacd38797e2109df70badb9615d",  # 58296d6
        "dd3bbd7ae90cef87d7bc73f580d6249441291031330662f22f4cc29b293f06b4",  # 551351b
        "fb31953c1ac8fbade407b66e3288c1ee040490f794d1f2e90505b899cfb43284",  # 2777b40
    },
    "requirements.txt": {
        "e0c099921ea46363a2a1c5a9fed980c25e4f7c60caf19467af6bbd6af9635f15",
        "1a04b391fe77591991639ee843fbea0c6ecd8e4cf9d059cbf24522b2c56bf7bd",  # 58296d6
    },
    # Vault modules changed at c3aa67a. Require an intact shipped copy.
    "vault_api.py": {
        "b3701c5e977fb6adf9b573ed23f1ae8b19008021fb17aed11fd7f791c033ef89",
        "ea54e728d600b8b11f8f925a7e2b445f738ef8d7aea0e098adc6331375dcd46d",
    },
    "entities.py": {
        "a0f53e6e467324fcab200c63d735dd401089df265151f57febabbe9c04dcb650",
        "fa8e22e84311c5bad3dc1c920d78f03c95e07426d7ab9604897d8078d50bf3c2",
    },
    "pages_api.py": {
        "a4c9d654a9bbb62971d36850c854995fcfb2327b7caac0aa30315e21c7ac0e06",  # 5d7c424
        "b8b9a35d89740074922c97f3f5e6275c77e0bcc19759aabc5321bbd7ae8ca830",
        "25702d046d76044371f870520d8130db255dcfb05c9cc1d74df56d018e467ff7",
    },
    "server.py": {
        "a81dacd40975fbbbd5c2adccfbf56ae2067524d65063fc2d795ff321fa3d0bcb",  # 0305d09
        "6430737f57fce68c73b4528b5bf6b5855186cca797e423a9b4be7788c34949c7",  # 603c2fa
        "c9cc6dd63bc006cf86de307508d5dcb3057fc60a2603b0995e1e7af284097e05",  # 5d7c424
        "73f927f859c1f9433531f1c80bb0947796c47a4ce675fb17c7e5850cf1fe0d13",  # 7406ba6
        "b68bd045a1a18fc3d26d9c278225f98aaa7c53f13e81ea9afab6a122f91b5317",  # 573e679
        "22835fc36af28444da625422a7f23bbe7749bb8fad7e49f896f8adcf786e4602",  # 08bb317
        "bc782560ac9e4f7b0b859e3960b9839bdf97df77dd35c994aa439c9b00d641ef",  # fb33351
        "1d911b875f2e606d37cba3d90e4e0236a4d48152d44b8d36d09419659228f31b",  # 4fa7e0d
        "e9eb73b17f816eab523a74031c31f0637db75d6bf4a33c61f58c44230b0063f0",  # c9252df
        "789578e155c52f986f38258736983bba93327b0d95d3567209cea123d269c307",  # 27181af, bf00f7c
        "1ce26393b6b1786454e4198c9080de2215fe3d31a0c74da0bfc3ba6df7b778ef",  # 58e9588
        "b854abbef015900ca8e623bf124c65caa454c6af3646136753c313ff435e1eb5",
        "0dfe41adf67a41b437a915140e26077399a5f8f3aebc7d04feb4a409f816266a",  # 58296d6
        "249f65d3caedd25b5f757725f6edd15d2d644a9d4620c9df6c6981f0c9215be4",  # 551351b
        "b2b0013840e123e2450a983a5fd337ca9a5ee16197e1df93b65145d2b828fd15",  # 2777b40
        "f9747bcd6def17b27970483dc7c3d9cff9f8fb305dd2350eb4b4a470a2101f6b",  # fe11a2c, fcf1179
    },
    # Install the companion before publishing the page which opens it.
    LANE: {None,
        "6936538292fe581982221b76f7a69c259d3a798f7d5f3fd730804102502975e6",  # 0305d09
        "9efc4ce856b8e56dbbcca4d08503907e80a9dc19486f87731ee93c40539b3a87",  # 603c2fa
        "32eae84241bb5c38ca1078354581f65064beb42bbfe095481265a8a1b65aaa4f",  # a38b2d7
        "f49f65797c49b31be189b109c5bb7c803640d85539d841fa7973fd38b0f3c472",  # 5d7c424
        "01d1259295bbbb184dad03b69c46ba9ecc017dc5e20fa75de4dd05be029615e0",  # ece866e
    },
    PAGE: {
        "69abf68a423e020267dcdddca20626d42be229d751da385887721510965932fc",  # 0305d09
        "decaea7d790fe0439604544ccc3315a3054ab456003e370f2f2294b8e9a3ba60",  # 603c2fa
        "e2fc6cd38c9189e946a7631fd85378ae39063a7d586b2c97e5e560cc4c6bf677",  # a38b2d7
        "e8096360162984ed4420d9625ee1c0866cb2c40b3b3bee42aa7d5e858b6f6322",  # ece866e
        "621fa319c47e50f64a79001a244977aedf0ea704fbb8956a9b0ebb9c8b4600f9",  # 5d7c424
        "5fb958058662133bdd41a54e6a70c5479d1ddb6948383f144071ff0073e5a7b0",  # 7406ba6
        "c28841dacd65b60c73838eacdef1b89154d668ef804ca31c7dc5a640b544d1f0",  # 573e679
        "1e93e49cbc91eb9d786d532d0460f4ccda75b8ff4c4042063f9d2b33de2db413",  # 08bb317
        "a0f84e2825d00ed9eb8f26da794e7f4b390ed7cc17e243df570ad58ea6602440",  # fb33351
        "2c8933f148f54962e6c667819fe7bea210a7010b3b5f53fc03aa89e4f6e1a623",  # 4fa7e0d
        "472604f5001e5b87109e49a1e7e1254ef127def3ff5f5311fc341f5bffb13894",  # bc8d0be
        "9de858220a42f30158dd9f0cf56877b8b8aeb3ec2eff0f6405ea0c95cb0697f2",  # c3aa67a
        "a0c76e6e291275d14ef52cb380d73769bfdfc854c884eca4bbb6034d8c1bb42d",  # c9252df
        "04c2ad5ee143e201f036df2a6b68abf85bef337b4d62eed30c79e068074f7d29",  # bf00f7c
        "be5d114a2eef7c022344509966e3cdc3efa96ecb517f497be880c98598830cc5",  # 27181af
        "20f2898d8610482104c4e299101cd5705180131ebb309f1ced5ac835d2e47b2e",  # 58e9588
        None,
        "33ad2fc13932519badf5370bb1e15d19a18ee6956be7facf2574640687c9578a",  # 38a0490
        "7c51ade9ea4e79f5a5c14e5044a502060ed57704126e668a8b162850575dcb03",  # 6adccb5
        "3bb1d0a812085591b96a2bce43ee62046697a7f2992c48241a145d30da4ecb8f",  # c5a29ca
        "575d92b6ec24edb96c6273682ccc873a401cf6e48b760fb687b048f5c5458338",  # 58296d6
        "b32a0b73d3e8d9907e19853057ffb4ef8680674a628020be9d187741c2056a36",  # 551351b
        "242d1a1bd5865264a2b9b86c697e9b60dfc6372907defe98091d09d5bef5266a",  # 2777b40
        "1596e43e846a71457e5349232c70375681be88a620e44c33e5f35b56f353d974",  # fe11a2c
        "9f6463df8e2fc69601553d270ac2f8ffd1bd7d443e99807d3a240fb365920e80",  # fcf1179
    },
}


class UpdateError(Exception):
    pass


def probe():
    """The unauthenticated response must require a code. No proxies or redirects."""
    connection = http.client.HTTPConnection("127.0.0.1", 8765, timeout=4)
    try:
        connection.request("GET", "/api/life", headers={"Host": "localhost:8765"})
        response = connection.getresponse()
        if response.status != 401:
            raise UpdateError("Turn on dashboard sign-in on this Mac before updating.")
        return response.getheader("X-Monosapiens-Pairing") == "desktop"
    except (OSError, http.client.HTTPException) as exc:
        raise UpdateError("Start Monosapiens on this Mac, then try again.") from exc
    finally:
        connection.close()


def restart(expect_pairing):
    """Use launchd directly so no access codes are read or passed to commands."""
    service = f"gui/{os.getuid()}/com.monosapiens.voice"
    subprocess.run(["/bin/launchctl", "kickstart", "-k", service], check=True, timeout=30,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(60):
        time.sleep(2)
        try:
            if probe() == expect_pairing:
                return
        except UpdateError:
            pass
    raise UpdateError("The local service did not restart in time.")


def ensure_qr(base):
    # Avoid rerunning the full voice, model or account setup.
    try:
        import qrcode
    except ImportError:
        uv = base / "bin" / "uv"
        if not uv.is_file():
            raise UpdateError("The package installer is missing. Reopen Monosapiens Setup.")
        try:
            subprocess.run([str(uv), "--no-config", "pip", "install", "--python", sys.executable,
                            "--no-deps", "qrcode==8.2"], check=True, timeout=120,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            import qrcode
        except (ImportError, OSError, subprocess.SubprocessError) as exc:
            raise UpdateError("Couldn't install the QR package. Check your internet connection and try again.") from exc


def read_file(path):
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise UpdateError(f"Cannot update a linked or unusual file ({path.name}).")
    return path.read_bytes() if path.exists() else None


def managed_page(base, digest, content):
    # Accept pages installed by the dashboard updater when its archived copy
    # still matches the installed page byte-for-byte.
    history = base / "cockpit-versions"
    return (not history.is_symlink() and bool(read_file(history / f"{digest}.previous"))
            and read_file(history / f"{digest}.html") == content)


def record_page(history, old, new):
    """Keep dashboard-only updates and restores working after this install."""
    parent = hashlib.sha256(old).hexdigest() if old is not None else "absent"
    current = hashlib.sha256(new).hexdigest()
    entries = [(f"{current}.html", new), (f"{current}.previous", f"{parent}\n".encode())]
    if old is not None:
        entries.insert(0, (f"{parent}.html", old))
    for name, contents in entries:
        dest = history / name
        existing = read_file(dest)
        if existing is None:
            replace(dest, None, contents)
        elif existing != contents:
            raise UpdateError("This dashboard has a different update history. The installed copy is unchanged.")


# Optional profile hook for releases which installed the original auto-filer.
# Never replace a custom profile or restart the Mac's shared Hermes gateway.
HOOK = "profile/plugins/monosapiens/__init__.py"
OLD_HOOK = "6d350f1b7fde14e5d997550943c190b844cb1dbe1a4995a3ef8557c704e5760a"
# Verify the GitHub ZIP's LF bytes and the previous Windows-packaged CRLF copy.
PREVIOUS_HOOKS = {
    "e49bd6832cc73ff6a1ce5f97e355a65b7e74beaf20bd159e06a2595d956b58a7",
    "f91ef806207a84e86967cce5eb97033cd48058f024ef9fe84cc694616a739e86",
    "6fbf2469eacf070897fbfa1e2a92a44604462d35249cc425155a9b5289182d3c",
    "d66878802603279bdacba2d8377ec6e25256c50c1d8785f6c73340f9e5da91f9",
    "b6cf81b36bac2a221e6c67203947d7b29ef1848de3c771bdd8131995c89995ce",
    "0a8bf8e6fc514d1b7a84933fa767b1ebdbb318cfe2872ba479558d764cabfab9",
    "80a9fafeace296ebd8754406f462f64c62c149bd0ff9ea96f00718768a827812",
    "43544eda3aa97202384d152346fa60f67b5d70788659442f46929867642b49f9",
    "03a569d1d437431d3f1c36d08162da4a39ccd8d2b135fa9f3fc02d1faf582858",
    "6ecdc5b2f752098281724b538d931555dbd43d8f0e0a687bcdf3c38de7907ed4",
    "771e9c5a7ff95f31f89f04edfd3b8e36ebb72edae9787e50ad0ec5817d0eb4c5",
    "b141b0ab89522162d4ee7ec2291e61ce73e481ecd7d687f0e6148a15ea78af93",
}


NEW_HOOKS = {
    "d0720beff19e5679cd27e07a9fff3c8fcc037c13a7d7eb1d32af1fc4e54e64d7",
    "a07bb0be9dd2f51fd08a0a9f3a5813270c9248cb6b30f31843d421c54deab6c3",
}

# Known releases only. A local code change stops the whole transaction.
for _name, _pins in {
    "vault_api.py": [
        "622251ac8af7af12c61fa5f5cdf2e721ca4dc906700c0f32cf86bad0c81883c5",
        "ea54e728d600b8b11f8f925a7e2b445f738ef8d7aea0e098adc6331375dcd46d"
    ],
    "entities.py": [
        "fa8e22e84311c5bad3dc1c920d78f03c95e07426d7ab9604897d8078d50bf3c2"
    ],
    "pages_api.py": [
        "603aba33c393d670a5d6db343958ba2fcd7c3079daf7d923cad9a9a19c81617b",
        "3abbd9224fdb7b8a2437c1dd71a545f28c70924fb9c2ea98e336227fbf86769e",
        "25702d046d76044371f870520d8130db255dcfb05c9cc1d74df56d018e467ff7",
        "7a540689b03bbfd1a71d371272473be6cbae4c1cfced164cd842c2ecbf990332",
        "a4c9d654a9bbb62971d36850c854995fcfb2327b7caac0aa30315e21c7ac0e06"
    ],
    "server.py": [
        "1b6eafa752d362b86795c6d6b2bfb27e30d90b8646f6f636e26b7c8a35676554",
        "8dae0e3a00f738effd003d203061fbfea0402c1aecb5a631c9168f570b972d0b",
        "422f223b2f326f6077edc28428a92962d7e7fdbc9d7f6023206cfbb5d861e40d",
        "263d84d07b69acfcc76cdc98c71565ee29cb0d29be77e24de006337fdb966330",
        "235689cc55182d5f3060ad808ec13d964a8786d6dd7ea0b00afbdba4ef8f2e5d",
        "b76869604811f2ac7850062cb2e2fdc0172100c1ae7c2a6a70f6372a219c2ee0",
        "62f03311b8f46362884d03339d8c17566e783855776462a5a538e44cd6c7c1a0",
        "22835fc36af28444da625422a7f23bbe7749bb8fad7e49f896f8adcf786e4602",
        "6430737f57fce68c73b4528b5bf6b5855186cca797e423a9b4be7788c34949c7",
        "73f927f859c1f9433531f1c80bb0947796c47a4ce675fb17c7e5850cf1fe0d13",
        "c9cc6dd63bc006cf86de307508d5dcb3057fc60a2603b0995e1e7af284097e05"
    ],
    "hud/cockpit/index.html": [
        "f597ed3c76d0b5b5c3167847a951a1c7b009f7d00bdf5cb9bbc77dd5132f4211",
        "d9192dd365efbc7a3ea2c5536331894723e364760aee627b51ff5867b4f4e713",
        "347b285b7d9919265b3347283bb90246eada70d87ea2771dcb01bdc1f4788fd9",
        "676140379fbe4c37804e32182adb051ecc170ac18901515aad7b312e892dc066",
        "7359e749e2736402fb0053310d31da297e7ebd36d1f2c7335530f0700d5e9ed1",
        "ff57cee08a2b877954fd7e202024c710d37241a468129315aa527413fe1057c4",
        "21d516cf20b7eda95fa91f7693af45257ede7392782ddff75b2ae7f578be1b73",
        "25c3df4cbc43ffb4ea359e9fe8c03ecc5fdfc281462a2ddbaa0a34eac97c8a6a",
        "79bbe444dd122c9b523e97b9c5f0eec7ced9cdc627532825883fe820d805dfc5",
        "b2484f0d923cc3f74e6fd6357fbce3dd0983a665563fcbb2eb80400321c7be6a",
        "621fa319c47e50f64a79001a244977aedf0ea704fbb8956a9b0ebb9c8b4600f9",
        "9d32c737b30a8198c6acd4e901cb0a78b6a2ef82e71c1134081ce81413260209",
        "c3a2bfb1f6ae8655b1023f4dbb0d136261e2d33239e7d5b85632b68a2e8f6c82",
        "e2fc6cd38c9189e946a7631fd85378ae39063a7d586b2c97e5e560cc4c6bf677",
        "e8096360162984ed4420d9625ee1c0866cb2c40b3b3bee42aa7d5e858b6f6322"
    ],
    "hud/cockpit/memory-lane.html": [
        "e73563cd3b7b2b4bd71af4a90de7b6294aacf7f79b2e746c57fd0eb1b31425be",
        "56f710b2629bc55b0655278a6ec4b48f1b9dd36f2f1a2a450f27f275d7cc2298",
        "ad9c3210dee6e076bc600bd181e53ed79b6f69b99d6fd09ad901cb07ca6a8607",
        "7d8fd4fb108d53fdd7b41b53573e3ea2fbea7d374fb51eca8fc41ff64d19fcde",
        "6ccd507024564d4563b85447ee103fce5855e70a5a14f7b943e3f511439fd7e2",
        "2dfe8170e7d5d90c01cb123089f82b487e67ef7c3cf8e1e5d7083c69ebae97c2",
        "01d1259295bbbb184dad03b69c46ba9ecc017dc5e20fa75de4dd05be029615e0",
        "32eae84241bb5c38ca1078354581f65064beb42bbfe095481265a8a1b65aaa4f",
        "f49f65797c49b31be189b109c5bb7c803640d85539d841fa7973fd38b0f3c472"
    ]
}.items():
    SUPPORTED[_name].update(_pins)

EXTRA = {
    "profile/skills/monosapiens/ms-coach/SKILL.md": ["3ad0c5f590844758daa05a1abe46b78d34034fefef8ee651aa07c2d759be49a5"],
    "server/chat_approvals.py": ["2060014941c296f65c1f03fc745b286ad809a46771c90d50eb22514e4ad68727"],
    "server/schema.json": [
        "7167050c3bc919f195e7a5d90d15b2ea8fa588b697b6914b6b61b32278d140c7"
    ],
    "server/extract.py": [
        "9f496d87b26f54c64c9398c958e59a5f7cc892c5ecada57f55176407627004a3"
    ],
    "server/forget.py": [
        "84278f486acb8d696e8f8ccf4bca3b49661cc5cd21b3685782df7b7f8b9ddfb6"
    ],
    "server/room_sync.py": ["2996a0dbac66892152a969aef4c20bffba25bf5a7362817c16388bed6f005e9d", ],
    "profile/plugins/monosapiens/entities.py": [
        "fa8e22e84311c5bad3dc1c920d78f03c95e07426d7ab9604897d8078d50bf3c2"
    ],
    "profile/plugins/monosapiens/extract.py": [
        "9f496d87b26f54c64c9398c958e59a5f7cc892c5ecada57f55176407627004a3"
    ],
    "profile/plugins/monosapiens/filer.py": [
        "6e326c6ca3aa5d5cd32e7536fef0c2058ede6f0a0c70dcd0dff5b7e9d907e864",
        "c87e80b13d4b1a2c27578fc0b16ffcadf1f1365278a6d059c4002d92fa313459"
    ],
    "profile/plugins/monosapiens/forget.py": [
        "84278f486acb8d696e8f8ccf4bca3b49661cc5cd21b3685782df7b7f8b9ddfb6"
    ],
    "profile/plugins/monosapiens/plugin.yaml": [
        "b4de6a7b59d172ab309b307e9c6f730248dc3f0c4a7a40273d5b009c2c18019b"
    ],
    "profile/plugins/monosapiens/schema.json": [
        "7167050c3bc919f195e7a5d90d15b2ea8fa588b697b6914b6b61b32278d140c7"
    ],
    "profile/plugins/monosapiens/schemas.py": [
        "89a99cee51a67a9002f08ee61895ae869cbc2e06c37e5e5c0cecdc38ac298df2"
    ],
    "profile/plugins/monosapiens/tools.py": [
        "6914c824ae6b052582c2f7bdf07d4a40d2e9473e53f10eee589a6053bc532149"
    ],
    "profile/plugins/monosapiens/room_sync.py": ["2996a0dbac66892152a969aef4c20bffba25bf5a7362817c16388bed6f005e9d", ],
    "profile/scripts/ms_noticed.py": ["e3d05eafa3b2c85b2135d30d2e420cc14103bb03020fd47c9b0f81d9e401b593"],
    "profile/SOUL.md": [
        "78c2daa0f68cb12d142a98cb578b59b4d8f4d3f4627ef45b7ae2842e1d7eb910",
        "696a27accffd8ffaff7061951217203c7f69399d1811d31faf092a2edd08b9ad",
        "979cca1391f03df2a49fb1f77b16ee9a2f51c0db3d31a8d431556a04f93e1fe1",
        "452b33c4ae642f88d0adbba83035409f664f4d8640b7bb4476ba18ac7ad7b05e",
        "78f3bea98c79e2525b1e14de21cc945c19e672321f597942e02da98b2048df80",
        "7047be1917fc7e53770aa82374b25be5fbe3e1bb0cd729a01191f8f787d0b046"
    ],
    "profile/skills/monosapiens/ms-people/SKILL.md": [
        "72489498959ba660e55e4e184eea54e3c996fa049b1ee9040d910d562b801b78"
    ]
}


def _regular_path(root, relative):
    result = root
    for part in Path(relative).parts:
        result /= part
        if result.is_symlink():
            raise UpdateError("Linked upgrade path. No changes made.")
    return result


def extra_changes(base, source, result):
    # A missing profile payload must never produce a half-upgraded entity reader.
    if b"from room_sync import" not in read_file(source / "entities.py"):
        return
    for key, known in EXTRA.items():
        new = read_file(_regular_path(source.parent, key))
        if not new:
            raise UpdateError("Missing update module " + key)
        if key.startswith("profile/") and not hook_path(base):
            continue
        dest = destination(base, key)
        if not dest.parent.is_dir():
            if key.endswith(".md") or key == "profile/scripts/ms_noticed.py":
                continue
            raise UpdateError("Incomplete Hermes installation. Run Setup first.")
        old = read_file(dest)
        if old == new:
            continue
        if old is not None and hashlib.sha256(old.replace(b"\r\n",b"\n")).hexdigest() not in known:
            if key.endswith(".md") or key == "profile/scripts/ms_noticed.py":
                print("Kept your custom " + key)
                continue
            raise UpdateError("Custom or unsupported " + key + ". Your installation is unchanged.")
        result[key] = old, new


def hook_path(base):
    folder = base.parent
    for part in (".hermes", "profiles", "monosapiens", "plugins", "monosapiens"):
        folder /= part
        if folder.is_symlink() or not folder.is_dir():
            return None
    return folder / "__init__.py"


def destination(base, name):
    if name in EXTRA:
        if name.startswith("profile/"):
            return _regular_path(base.parent, ".hermes/profiles/monosapiens/" + name[8:])
        return _regular_path(base / "app", name)
    if name != HOOK:
        return base / "app/server" / name
    target = hook_path(base)
    if target is None:
        raise UpdateError("The profile location changed during the update.")
    return target


def changes(base, source):
    server = base / "app" / "server"
    for folder in (base, base / "app", server, server / "hud", server / "hud/cockpit",
                   source, source / "hud", source / "hud/cockpit"):
        if folder.is_symlink() or (not folder.is_dir() and folder != server / "hud/cockpit"):
            raise UpdateError("Use a regular Monosapiens installation and an intact update.")
    if server.resolve() == source.resolve() or not read_file(server / "server.py"):
        raise UpdateError("Open the new Setup app or run the update from a separate download or Git checkout.")
    result = {}
    for name, known in SUPPORTED.items():
        new = read_file(source / name)
        if not new:
            raise UpdateError("The update is incomplete. Download a fresh copy.")
        old = read_file(server / name)
        if old == new:
            continue
        digest = hashlib.sha256(old).hexdigest() if old is not None else None
        if digest not in known and not (name == PAGE and managed_page(base, digest, old)):
            raise UpdateError(f"Your copy of {name} has changes or a different version. It was left untouched.")
        result[name] = old, new
    target = hook_path(base)
    if target and target.is_file() and not target.is_symlink():
        old = read_file(target)
        if old and hashlib.sha256(old).hexdigest() in PREVIOUS_HOOKS | {OLD_HOOK}:
            new = read_file(source.parent / HOOK)
            if not new or hashlib.sha256(new).hexdigest() not in NEW_HOOKS:
                raise UpdateError("The filing hook is missing or changed. Extract the complete update first.")
            result[HOOK] = old, new
    extra_changes(base, source, result)
    return result


def replace(path, expected, data):
    if data is None:
        if read_file(path) != expected:
            raise UpdateError(f"{path.name} changed during the update.")
        path.unlink()
        return
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as pending:
        temp = Path(pending.name)
        try:
            pending.write(data)
            pending.close()
            if read_file(path) != expected:
                raise UpdateError(f"{path.name} changed during the update.")
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)


def install(base, files, was_ready):
    server = base / "app/server"
    # Share the dashboard updater's lock. Keep previous files outside the served tree.
    history = base / "cockpit-versions"
    if history.is_symlink():
        raise UpdateError("The update history must be a regular folder.")
    history.mkdir(mode=0o700, exist_ok=True)
    lock = history / "busy"
    try:
        lock.mkdir(mode=0o700)
    except FileExistsError as exc:
        raise UpdateError("Another dashboard update is underway. Try again when it finishes.") from exc
    try:
        ensure_qr(base)
        backup = Path(tempfile.mkdtemp(prefix="before-phone-", dir=history))
        for name, (old, _) in files.items():
            if old is not None:
                save = backup / name
                save.parent.mkdir(parents=True, exist_ok=True)
                save.write_bytes(old)
        if PAGE in files:
            record_page(history, *files[PAGE])
        (server / PAGE).parent.mkdir(exist_ok=True)
        applied = []
        restarted = False
        try:
            for name, (old, new) in files.items():
                replace(destination(base, name), old, new)
                applied.append(name)
            if not was_ready or any(name.endswith(".py") and name != HOOK for name in files):
                restarted = True
                restart(True)
        except (Exception, KeyboardInterrupt) as exc:
            try:
                conflicts = []
                for name in reversed(applied):
                    old, new = files[name]
                    try:
                        replace(destination(base, name), new, old)
                    except (OSError, UpdateError):
                        conflicts.append(name)
                if conflicts:
                    raise UpdateError("A file changed during recovery.")
                if restarted:
                    restart(was_ready)
            except Exception as recovery:
                raise UpdateError(f"Couldn't restart or restore automatically. Previous files are in {backup}.") from recovery
            raise UpdateError("Couldn't finish the update. The previous files are back in place.") from exc
    finally:
        lock.rmdir()


def main(action):
    if sys.platform != "darwin" or os.geteuid() == 0:
        raise UpdateError("Use your usual Mac account without sudo.")
    base = Path.home() / ".monosapiens"
    source = Path(__file__).resolve().parents[1] / "server"
    ready = probe()
    files = changes(base, source)
    if ready and not files:
        return 0
    if action == "--check":
        return 3
    if action in {"--interactive", "--voice"}:
        print("This updates the local service, voice and dashboard" + (" and adds phone pairing" if not ready else "") + ".")
        print("Monosapiens may restart briefly. Your vault and sign-in settings stay in place.")
        if any(name.startswith("profile/") for name in files):
            print("Restart the Monosapiens Hermes profile after the update to load its new tools. Other profiles stay running.")
        if input("Continue? [y/N] ").strip().lower() not in {"y", "yes"}:
            print("Nothing changed.")
            return 2
    elif action != "--install":
        raise UpdateError("Run Update Monosapiens.command or open Monosapiens Setup.")
    install(base, files, ready)
    return 0


if __name__ == "__main__":
    os.umask(0o077)
    try:
        sys.exit(main(sys.argv[1] if len(sys.argv) == 2 else "--check"))
    except UpdateError as error:
        print(error)
    except (OSError, EOFError):
        print("Couldn't access the local Monosapiens files. Check your Mac installation.")
    sys.exit(1)
