# Linux Installation

Nuvio offers various packages for installation on Linux Distributions.

The GitHub release page has .deb, .rpm, .flatpak, and .AppImage package formats available for download.

## Debian

For Debian or debian based distros, Nuvio offers Nuvio-Linux-x86_64-*.deb package.

1. **Download the package.** Grab the latest [.deb package from the official GitHub releases](https://github.com/NuvioMedia/NuvioDesktop/releases/latest).
2. **Launch the setup.** Double-click the downloaded file to install the package.
3. Or, If you like to use the terminal, type:

```
sudo apt install Nuvio-Linux-x86_64-*.deb
```

## RHEL/Fedora

For RHEL or RHEL based distros like Fedora, Nuvio offers Nuvio-Linux-x86_64-*.rpm package.

1. **Download the package.** Grab the latest [.rpm package from the official GitHub releases](https://github.com/NuvioMedia/NuvioDesktop/releases/latest).
2. **Launch the setup.** Double-click the downloaded file to install the package.
3. Or, If you like to use the terminal, type:

```
sudo dnf install Nuvio-Linux-x86_64-*.rpm
```

## AppImage

AppImage is a package format that is made executable and runs without the need to install.

1. **Download the package.** Grab the latest [.AppImage package from the official GitHub releases](https://github.com/NuvioMedia/NuvioDesktop/releases/latest).
2. **Launch the app.** Double-click the downloaded file to launch the app.

In case the app doesn't launch, you need to add execute permission to the file.

Using terminal, type:
```
chmod a+x Nuvio-Linux-x86-64-*.AppImage
```

To run the app, type:
```
./Nuvio-Linux-x86-64-*.AppImage
```

## Flatpak

Flatpak is an application packaging format that is used to install applications on any Linux Distribution.

Your Linux distribution must have flatpak installed.

1. **Download the package.** Grab the latest [.flatpak package from the official GitHub releases](https://github.com/NuvioMedia/NuvioDesktop/releases/latest).
2. **Install the app.** Double-click the downloaded file to install the app.
3. Or, If you like to use the terminal, type:

```
flatpak install Nuvio-Linux-x86_64-*.flatpak
```

Thats about it. Choose any package format you like! The Desktop application is in alpha so bugs are expected.