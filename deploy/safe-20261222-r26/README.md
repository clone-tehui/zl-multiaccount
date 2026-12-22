Release safe-20261222-r26 (zalo). Built as an overlay on the previous production image.

portal.json is written to a temporary file and renamed. An unreadable portal.json keeps the cached state, or stops startup, instead of returning an empty user list. The booking lookup accepts only the configured CHIHOME_BOOKING_BRIDGE_SECRET. Operational events no longer carry password hashes.
