use std::env;
use std::io::{self, Read, Write};
use std::net::{IpAddr, TcpListener, TcpStream};
use std::process::{Command, ExitCode};
use std::thread;

const INDEX: &[u8] = include_bytes!("../web/index.html");
const STYLES: &[u8] = include_bytes!("../web/styles.css");
const APP: &[u8] = include_bytes!("../web/app.js");
const STAR_CHART: &[u8] = include_bytes!("../starchart.png");

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("blink: {message}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), String> {
    let options = Options::from_args(env::args().skip(1))?;
    let listener = TcpListener::bind((options.host, options.port)).map_err(|error| {
        format!(
            "could not listen on {}:{}: {error}",
            options.host, options.port
        )
    })?;
    let address = listener
        .local_addr()
        .map_err(|error| format!("could not read server address: {error}"))?;
    let url = display_url(address.ip(), address.port());

    println!("Star Chart Inverter is running at {url}");
    println!("Press Ctrl+C to stop.");

    if options.open_browser {
        open_browser(&url);
    }

    for stream in listener.incoming() {
        match stream {
            Ok(stream) => {
                thread::spawn(move || {
                    if let Err(error) = respond(stream) {
                        eprintln!("blink: request error: {error}");
                    }
                });
            }
            Err(error) => eprintln!("blink: connection error: {error}"),
        }
    }
    Ok(())
}

#[derive(Debug, PartialEq)]
struct Options {
    host: IpAddr,
    port: u16,
    open_browser: bool,
}

impl Options {
    fn from_args(args: impl Iterator<Item = String>) -> Result<Self, String> {
        let mut host: IpAddr = IpAddr::from([127, 0, 0, 1]);
        let mut port = 7878;
        let mut open_browser = true;
        let mut args = args.peekable();

        while let Some(argument) = args.next() {
            match argument.as_str() {
                "--no-open" => open_browser = false,
                "--host" => {
                    let value = args.next().ok_or("--host requires an IP address")?;
                    host = value
                        .parse::<IpAddr>()
                        .map_err(|_| format!("invalid host: {value}"))?;
                }
                "--port" => {
                    let value = args.next().ok_or("--port requires a number")?;
                    port = value
                        .parse::<u16>()
                        .map_err(|_| format!("invalid port: {value}"))?;
                }
                "-h" | "--help" => {
                    println!("Usage: blink [--host HOST] [--port PORT] [--no-open]");
                    println!("\n  --host HOST  IP address to bind (default: 127.0.0.1, use 0.0.0.0 for all interfaces)");
                    println!("  --port PORT  Local HTTP port (default: 7878)");
                    println!("  --no-open    Do not open the browser automatically");
                    std::process::exit(0);
                }
                _ => return Err(format!("unknown option: {argument}")),
            }
        }

        Ok(Self {
            host,
            port,
            open_browser,
        })
    }
}

fn display_url(ip: IpAddr, port: u16) -> String {
    match ip {
        IpAddr::V4(ip) if ip.is_unspecified() => format!("http://127.0.0.1:{port}"),
        IpAddr::V6(ip) if ip.is_unspecified() => format!("http://[::1]:{port}"),
        IpAddr::V6(ip) => format!("http://[{ip}]:{port}"),
        IpAddr::V4(ip) => format!("http://{ip}:{port}"),
    }
}

fn respond(mut stream: TcpStream) -> io::Result<()> {
    stream.set_read_timeout(Some(std::time::Duration::from_secs(2)))?;
    let mut buffer = [0_u8; 2048];
    let read = stream.read(&mut buffer)?;
    let request = String::from_utf8_lossy(&buffer[..read]);
    let path = request
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .unwrap_or("/")
        .split('?')
        .next()
        .unwrap_or("/");

    let (status, content_type, body) = route(path);
    let headers = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(headers.as_bytes())?;
    stream.write_all(body)?;
    Ok(())
}

fn route(path: &str) -> (&'static str, &'static str, &'static [u8]) {
    match path {
        "/" | "/index.html" => ("200 OK", "text/html; charset=utf-8", INDEX),
        "/styles.css" => ("200 OK", "text/css; charset=utf-8", STYLES),
        "/app.js" => ("200 OK", "text/javascript; charset=utf-8", APP),
        "/starchart.png" => ("200 OK", "image/png", STAR_CHART),
        "/health" => ("200 OK", "text/plain; charset=utf-8", b"ok\n"),
        _ => ("404 Not Found", "text/plain; charset=utf-8", b"Not found\n"),
    }
}

fn open_browser(url: &str) {
    let result = if cfg!(target_os = "windows") {
        Command::new("cmd").args(["/C", "start", "", url]).spawn()
    } else if cfg!(target_os = "macos") {
        Command::new("open").arg(url).spawn()
    } else {
        Command::new("xdg-open").arg(url).spawn()
    };

    if let Err(error) = result {
        eprintln!("blink: could not open a browser ({error}); visit {url}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_options() {
        let options = Options::from_args(
            ["--port", "9000", "--no-open"]
                .into_iter()
                .map(str::to_owned),
        )
        .unwrap();
        assert_eq!(
            options,
            Options {
                host: "127.0.0.1".parse().unwrap(),
                port: 9000,
                open_browser: false
            }
        );
    }

    #[test]
    fn parses_host() {
        let options = Options::from_args(
            ["--host", "0.0.0.0", "--no-open"]
                .into_iter()
                .map(str::to_owned),
        )
        .unwrap();
        assert_eq!(
            options,
            Options {
                host: "0.0.0.0".parse().unwrap(),
                port: 7878,
                open_browser: false
            }
        );
    }

    #[test]
    fn rejects_invalid_port() {
        assert!(Options::from_args(["--port", "many"].into_iter().map(str::to_owned)).is_err());
    }

    #[test]
    fn rejects_invalid_host() {
        assert!(Options::from_args(["--host", "example.com"].into_iter().map(str::to_owned)).is_err());
        assert!(Options::from_args(["--host"].into_iter().map(str::to_owned)).is_err());
    }

    #[test]
    fn displays_unspecified_hosts_as_loopback() {
        assert_eq!(display_url("0.0.0.0".parse().unwrap(), 7878), "http://127.0.0.1:7878");
        assert_eq!(display_url("::".parse().unwrap(), 7878), "http://[::1]:7878");
        assert_eq!(display_url("127.0.0.1".parse().unwrap(), 7878), "http://127.0.0.1:7878");
        assert_eq!(display_url("192.168.1.5".parse().unwrap(), 9000), "http://192.168.1.5:9000");
        assert_eq!(display_url("::1".parse().unwrap(), 7878), "http://[::1]:7878");
    }

    #[test]
    fn serves_known_assets_and_rejects_unknown_paths() {
        assert_eq!(route("/health").0, "200 OK");
        assert_eq!(route("/starchart.png").1, "image/png");
        assert_eq!(route("/missing").0, "404 Not Found");
    }
}
