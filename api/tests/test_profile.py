from tests.test_repos import member

API = "/api/v1"


def test_profile_edit_is_persistent_and_public(anon):
    alice = member("alice@example.com", "alice")
    bob = member("bob@example.com", "bob")
    fields = {
        "name": "Alice Example",
        "avatarUrl": "/avatars/avatar-1.png",
        "bio": "Building models",
        "pronouns": "they/them",
        "company": "Garage",
        "location": "Pune",
        "website": "https://example.com",
        "publicEmail": "hello@example.com",
        "timezone": "Asia/Kolkata",
        "socials": [{"kind": "github", "url": "https://github.com/alice"}],
        "readme": "### Hello",
        "status": {"emoji": "👋", "text": "Here"},
    }
    assert anon.patch(f"{API}/auth/me/profile", json=fields).status_code == 401
    assert alice.patch(f"{API}/auth/me/profile", json=fields).status_code == 200
    public = anon.get(f"{API}/users/alice").json()["user"]
    for key, value in fields.items():
        if key != "status":
            assert public[key] == value
    assert public["status"]["text"] == "Here"
    assert bob.patch(f"{API}/auth/me/profile", json={"bio": "Bob's bio"}).status_code == 200
    assert anon.get(f"{API}/users/alice").json()["user"]["bio"] == "Building models"
    assert alice.patch(f"{API}/auth/me/profile", json={"status": None, "bio": ""}).status_code == 200
    updated = anon.get(f"{API}/users/alice").json()["user"]
    assert updated["status"] is None and updated["bio"] == ""
    assert updated["website"] == "https://example.com"


def test_profile_rejects_unsafe_links_and_invalid_timezone():
    alice = member("alice@example.com", "alice")
    assert alice.patch(f"{API}/auth/me/profile", json={"avatarUrl": "javascript:alert(1)"}).status_code == 422
    assert alice.patch(f"{API}/auth/me/profile", json={"website": "javascript:alert(1)"}).status_code == 422
    assert alice.patch(f"{API}/auth/me/profile", json={"socials": [{"kind": "other", "url": "javascript:alert(1)"}]}).status_code == 422
    assert alice.patch(f"{API}/auth/me/profile", json={"timezone": "Bad/Zone"}).status_code == 422


def test_profile_picture_presets(anon):
    alice = member("alice@example.com", "alice")
    # The tech set in the picker, and the retired animal set so earlier choices keep working
    for url in ("/avatars/tech/terminal.svg", "/avatars/tech/hacker.svg", "/avatars/avatar-10.png"):
        assert alice.patch(f"{API}/auth/me/profile", json={"avatarUrl": url}).status_code == 200
        assert anon.get(f"{API}/users/alice").json()["user"]["avatarUrl"] == url
    # Only real presets: no other local paths
    assert alice.patch(f"{API}/auth/me/profile", json={"avatarUrl": "/avatars/tech/../../secret.svg"}).status_code == 422
    assert alice.patch(f"{API}/auth/me/profile", json={"avatarUrl": "/avatars/tech/nope.svg"}).status_code == 422
