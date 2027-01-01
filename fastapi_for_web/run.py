import argparse
from getpass import getpass

from app.services.provider_credentials import PATHS, store

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Gurutex API")
    parser.add_argument("--configure-login", choices=tuple(PATHS))
    args = parser.parse_args()
    if args.configure_login:
        username = input("Username: ").strip()
        password = getpass("Password: ")
        if not username or not password:
            parser.error("Enter both username and password.")
        store(args.configure_login, username, password)
        print(f"Saved {args.configure_login} login for the current Windows account.")
        raise SystemExit(0)

    from app.main import app
    import uvicorn

    uvicorn.run(
        app,
        host="192.168.0.180",
        port=8051,
        log_level="info"
    )
else:
    from app.main import app
