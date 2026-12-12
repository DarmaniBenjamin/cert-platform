/**
 * Python modules installed in the browser's Python: small, faithful versions of the netmiko and
 * requests APIs that talk to the lesson's simulated devices through the _passpath bridge
 * (lib/python/bridge.ts). Scripts written against them run unchanged on real devices.
 */

export const NETMIKO = `
"""A netmiko-compatible client for PassPath's simulated Cisco devices."""
import json as _json
import _passpath

__version__ = "4.4.0-passpath"


class NetmikoBaseException(Exception):
    pass


class NetmikoTimeoutException(NetmikoBaseException):
    pass


class NetmikoAuthenticationException(NetmikoBaseException):
    pass


class ReadTimeout(NetmikoBaseException):
    pass


_SUPPORTED = {"cisco_ios", "cisco_xe", "cisco_ios_ssh", "cisco_xe_ssh", "cisco_nxos", "autodetect"}


class BaseConnection:
    def __init__(self, device_type="cisco_ios", host=None, ip=None, username="", password="", secret="", port=22, **kwargs):
        if device_type not in _SUPPORTED:
            raise ValueError(f"Unsupported 'device_type' currently supported platforms are: {', '.join(sorted(_SUPPORTED))}")
        self.host = host or ip
        if not self.host:
            raise ValueError("Either ip or host must be set")
        self.device_type = device_type
        self.username = username
        self.port = port
        result = _json.loads(_passpath.connect(self.host, username or "", password or ""))
        if result.get("error") == "auth":
            raise NetmikoAuthenticationException(result["message"])
        if result.get("error"):
            raise NetmikoTimeoutException(result["message"])
        self._id = result["id"]
        self._open = True

    def _check(self):
        if not self._open:
            raise OSError("Socket is closed")

    def find_prompt(self):
        self._check()
        return _passpath.prompt(self._id)

    def enable(self, *args, **kwargs):
        return ""

    def send_command(self, command_string, *args, **kwargs):
        self._check()
        return _passpath.send_command(self._id, str(command_string))

    def send_command_timing(self, command_string, *args, **kwargs):
        return self.send_command(command_string)

    def send_config_set(self, config_commands=None, *args, **kwargs):
        self._check()
        if config_commands is None:
            return ""
        if isinstance(config_commands, str):
            config_commands = [config_commands]
        return _passpath.send_config_set(self._id, [str(c) for c in config_commands])

    def send_config_from_file(self, config_file=None, **kwargs):
        with open(config_file) as f:
            return self.send_config_set(f.read().splitlines())

    def save_config(self, *args, **kwargs):
        return self.send_command("write memory")

    def disconnect(self):
        self._open = False

    def is_alive(self):
        return self._open

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.disconnect()
        return False


def ConnectHandler(*args, **kwargs):
    return BaseConnection(*args, **kwargs)


class exceptions:
    NetmikoTimeoutException = NetmikoTimeoutException
    NetmikoAuthenticationException = NetmikoAuthenticationException
    ReadTimeout = ReadTimeout
`;

export const REQUESTS = `
"""A requests-compatible client for the RESTCONF APIs of PassPath's simulated devices."""
import json as _json
import _passpath

__version__ = "2.32.0-passpath"


class RequestException(IOError):
    pass


class ConnectionError(RequestException):
    pass


class HTTPError(RequestException):
    def __init__(self, message, response=None):
        super().__init__(message)
        self.response = response


class exceptions:
    RequestException = RequestException
    ConnectionError = ConnectionError
    HTTPError = HTTPError


_REASONS = {200: "OK", 201: "Created", 204: "No Content", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 405: "Method Not Allowed"}


class Response:
    def __init__(self, status_code, body, url):
        self.status_code = status_code
        self.url = url
        self.reason = _REASONS.get(status_code, "")
        self._body = body
        self.text = "" if body is None else _json.dumps(body, indent=2)
        self.headers = {"Content-Type": "application/yang-data+json"} if body is not None else {}

    @property
    def ok(self):
        return self.status_code < 400

    def json(self):
        if self._body is None:
            raise ValueError("Expecting value: line 1 column 1 (char 0)")
        return self._body

    def raise_for_status(self):
        if not self.ok:
            raise HTTPError(f"{self.status_code} Client Error: {self.reason} for url: {self.url}", response=self)

    def __repr__(self):
        return f"<Response [{self.status_code}]>"


def request(method, url, data=None, json=None, auth=None, headers=None, verify=True, timeout=None, **kwargs):
    body = json
    if body is None and data is not None:
        body = _json.loads(data) if isinstance(data, (str, bytes)) and data else data
    result = _json.loads(_passpath.restconf(method, url, _json.dumps(body) if body is not None else "", list(auth) if auth else None))
    if result.get("error"):
        raise ConnectionError(result["message"])
    payload = _json.loads(result["body"]) if result["body"] else None
    return Response(result["status"], payload, url)


def get(url, **kwargs):
    return request("GET", url, **kwargs)


def put(url, data=None, **kwargs):
    return request("PUT", url, data=data, **kwargs)


def patch(url, data=None, **kwargs):
    return request("PATCH", url, data=data, **kwargs)


def post(url, data=None, **kwargs):
    return request("POST", url, data=data, **kwargs)


def delete(url, **kwargs):
    return request("DELETE", url, **kwargs)


class packages:
    class urllib3:
        @staticmethod
        def disable_warnings(*args, **kwargs):
            pass
`;

export const URLLIB3 = `
def disable_warnings(*args, **kwargs):
    pass


class exceptions:
    class InsecureRequestWarning(Warning):
        pass
`;
