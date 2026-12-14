"""Per-match virtual-bot looks. Never reads/writes a player's inventory."""
import json
import random
from tank_halos import SUPPORTED as HALOS
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def catalog():
    value=json.loads(Path(__file__).with_name('bot_cosmetic_catalog.json').read_text(encoding='utf8'))
    if value.get('schemaVersion')!=1:raise ValueError('Unsupported bot cosmetic catalog')
    return value


def valid_avatar(value):
    """Saved virtual bots may contain the old icon-only pool; repair without RNG."""
    return value if value in catalog()['avatars'] else 2801001


def _look_rng(rng):
    cloned=random.Random()
    try:
        cloned.setstate(rng.getstate())
    except NotImplementedError:
        cloned=random.SystemRandom()
    return cloned


def roll(bot,rng=None,*,skin_only=False):
    from bot_setup import AI_EXTERNALS
    rng=rng or random.SystemRandom()
    pool=catalog()
    bot['tank_ext']=AI_EXTERNALS.get(bot['tank_id'], 0)
    bot['cosmetics_tank_id']=bot['tank_id']
    if not skin_only:
        avatar_rng=_look_rng(rng)
        rng.randrange(pool['avatarRollCount'])
        bot['avatar']=avatar_rng.choice(pool['avatars'])
        bot['decorate_id']=rng.choice(pool['backgrounds'])
        bot['halo_id']=0


def prepare_selection(state,*,resuming=False,rng=None):
    # A repeated C212 and reconnect must retain exactly the same choices.
    if resuming or state.get('battle') or (state.get('room') or {}).get('tank_test'):return
    bots=[b for b in state.get('bots',[]) if b.get('in_room',True)]
    if state.pop('bot_cosmetics_prepared',False) and all(b.get('cosmetics_tank_id')==b['tank_id'] for b in bots):return
    for bot in bots:roll(bot,rng)
