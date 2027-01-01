//! How the desktop pet moves by itself: thrown by hand, and strolling about (FR-60).
//!
//! Pure arithmetic in physical pixels, so it can be tested without a window; the shell moves the
//! window and says where the screens are. Two promises hold for every screen layout:
//! a throw always ends with the whole pet on a screen, and a stroll never leaves the screen or
//! goes far from where the person put the pet.

/// A screen's usable part (without the taskbar or menu bar), in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Area {
    fn holds(&self, x: f64, y: f64) -> bool {
        x >= self.x && y >= self.y && x < self.x + self.w && y < self.y + self.h
    }

    /// The nearest place where a square pet of this size is completely inside.
    fn clamp(&self, x: f64, y: f64, size: f64) -> (f64, f64) {
        (
            x.clamp(self.x, (self.x + self.w - size).max(self.x)),
            y.clamp(self.y, (self.y + self.h - size).max(self.y)),
        )
    }

    /// Squared distance from a point to this area (0 inside).
    fn away(&self, x: f64, y: f64) -> f64 {
        let dx = (self.x - x).max(0.0).max(x - (self.x + self.w));
        let dy = (self.y - y).max(0.0).max(y - (self.y + self.h));
        dx * dx + dy * dy
    }
}

/// Where the pet was at a moment of a drag: milliseconds, x, y.
pub type Sample = (f64, f64, f64);

/// Only the end of a drag counts: a wild swing followed by a careful placing is not a throw.
pub const LOOK_BACK_MS: f64 = 100.0;
/// Let go this long after the last movement and the pet was put down, not thrown.
pub const STILL_MS: f64 = 50.0;
/// Slower than this (logical pixels per millisecond) is putting it down.
pub const THROW_SPEED: f64 = 0.7;
/// Faster than this is treated as this, so no throw crosses a wall of screens.
pub const TOP_SPEED: f64 = 4.0;
/// Each bounce keeps this much of the speed.
const BOUNCE: f64 = 0.55;
/// How quickly the slide dies down: after this many milliseconds a third of the speed is left.
const SLIDE_MS: f64 = 300.0;
/// Slower than this the pet has stopped.
const STOP_SPEED: f64 = 0.04;
/// A throw never lasts longer than this, whatever the numbers say.
pub const LONGEST_MS: f64 = 4000.0;

/// The speed the pet was let go with, in physical pixels per millisecond, or `None` if it was put
/// down. `scale` is the screen's (1.0 = 100%).
pub fn throw_speed(samples: &[Sample], now_ms: f64, scale: f64) -> Option<(f64, f64)> {
    if scale <= 0.0 {
        return None;
    }
    // The last moment it really moved; held still at the end is not a throw.
    let moved = samples
        .windows(2)
        .rev()
        .find(|w| (w[0].1, w[0].2) != (w[1].1, w[1].2))
        .map(|w| w[1])?;
    if now_ms - moved.0 > STILL_MS {
        return None;
    }
    let first = samples
        .iter()
        .find(|s| s.0 >= moved.0 - LOOK_BACK_MS && s.0 < moved.0)?;
    let dt = (moved.0 - first.0).max(1.0);
    let (vx, vy) = ((moved.1 - first.1) / dt, (moved.2 - first.2) / dt);
    let speed = vx.hypot(vy);
    if speed < THROW_SPEED * scale {
        return None;
    }
    let keep = (TOP_SPEED * scale / speed).min(1.0);
    Some((vx * keep, vy * keep))
}

/// A thrown pet: its square's top-left corner and speed.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Flight {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    spent_ms: f64,
}

impl Flight {
    pub fn new(at: (f64, f64), speed: (f64, f64)) -> Self {
        Self {
            x: at.0,
            y: at.1,
            vx: speed.0,
            vy: speed.1,
            spent_ms: 0.0,
        }
    }

    /// Move on by `dt_ms`. It slides, slows down, and bounces softly off the edges of the
    /// screens; where two screens touch it passes from one to the other. Returns whether it is
    /// still moving; once it has stopped, the pet is completely on a screen.
    pub fn step(&mut self, dt_ms: f64, size: f64, scale: f64, areas: &[Area]) -> bool {
        self.spent_ms += dt_ms;
        let half = size / 2.0;
        let on_a_screen = |x: f64, y: f64| areas.iter().any(|a| a.holds(x, y));
        // The edge in front must stay on some screen, judged at the height of the pet's middle.
        let nx = self.x + self.vx * dt_ms;
        let front = if self.vx > 0.0 { nx + size - 1.0 } else { nx };
        if on_a_screen(front, self.y + half) {
            self.x = nx;
        } else {
            self.vx *= -BOUNCE;
        }
        let ny = self.y + self.vy * dt_ms;
        let front = if self.vy > 0.0 { ny + size - 1.0 } else { ny };
        if on_a_screen(self.x + half, front) {
            self.y = ny;
        } else {
            self.vy *= -BOUNCE;
        }
        let slow = (-dt_ms / SLIDE_MS).exp();
        self.vx *= slow;
        self.vy *= slow;
        if self.vx.hypot(self.vy) < STOP_SPEED * scale || self.spent_ms >= LONGEST_MS {
            (self.x, self.y) = bring_in((self.x, self.y), size, areas);
            (self.vx, self.vy) = (0.0, 0.0);
            return false;
        }
        true
    }
}

/// The nearest place where the whole pet is on one screen: the screen its middle is on, or else
/// the closest one. Without any screen it stays where it is.
pub fn bring_in(at: (f64, f64), size: f64, areas: &[Area]) -> (f64, f64) {
    let (cx, cy) = (at.0 + size / 2.0, at.1 + size / 2.0);
    areas
        .iter()
        .min_by(|a, b| a.away(cx, cy).total_cmp(&b.away(cx, cy)))
        .map_or(at, |a| a.clamp(at.0, at.1, size))
}

/// How far to either side of its own spot the pet strolls, in logical pixels.
pub const STROLL_RANGE: f64 = 240.0;
/// Shorter than this is not worth getting up for.
const STROLL_MIN: f64 = 48.0;
/// Strolling speed, logical pixels per millisecond.
pub const STROLL_SPEED: f64 = 0.07;

/// Where the next stroll goes: a place to the left or right of `home`, the spot the person chose,
/// at the same height and on the same screen. `roll` is any number from 0 to 1. `None` when
/// there is no room.
pub fn stroll_target(
    home_x: f64,
    at_x: f64,
    size: f64,
    scale: f64,
    area: Area,
    roll: f64,
) -> Option<f64> {
    let range = STROLL_RANGE * scale;
    let low = (home_x - range).max(area.x);
    let high = (home_x + range).min(area.x + area.w - size);
    if high <= low {
        return None;
    }
    let roll = if roll.is_finite() {
        roll.clamp(0.0, 1.0)
    } else {
        0.5
    };
    let mut to = low + (high - low) * roll;
    if (to - at_x).abs() < STROLL_MIN * scale {
        // Too close to bother: the far end instead.
        to = if at_x - low > high - at_x { low } else { high };
    }
    ((to - at_x).abs() >= STROLL_MIN * scale).then_some(to)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ONE: [Area; 1] = [Area {
        x: 0.0,
        y: 0.0,
        w: 1920.0,
        h: 1040.0,
    }];
    const SIZE: f64 = 128.0;

    fn land(mut f: Flight, areas: &[Area]) -> Flight {
        let mut steps = 0;
        while f.step(16.0, SIZE, 1.0, areas) {
            steps += 1;
            assert!(steps < 1000, "a throw must end");
        }
        f
    }

    fn whole_pet_on_one_screen(f: &Flight, areas: &[Area]) -> bool {
        areas
            .iter()
            .any(|a| f.x >= a.x && f.y >= a.y && f.x + SIZE <= a.x + a.w && f.y + SIZE <= a.y + a.h)
    }

    #[test]
    fn a_quick_flick_is_a_throw_and_a_careful_placing_is_not() {
        let flick: Vec<Sample> = (0..8)
            .map(|i| (f64::from(i) * 15.0, f64::from(i) * 30.0, 0.0))
            .collect();
        let (vx, vy) = throw_speed(&flick, 110.0, 1.0).unwrap();
        assert!((vx - 2.0).abs() < 0.01 && vy == 0.0, "{vx} {vy}");

        let slow: Vec<Sample> = (0..8)
            .map(|i| (f64::from(i) * 15.0, f64::from(i) * 4.0, 0.0))
            .collect();
        assert_eq!(throw_speed(&slow, 110.0, 1.0), None);

        // Swung about, then held still before letting go.
        let mut held = flick.clone();
        held.extend((8..14).map(|i| (f64::from(i) * 15.0, 210.0, 0.0)));
        assert_eq!(throw_speed(&held, 200.0, 1.0), None);
        // Nothing seen at all, one look only, or a nonsense scale.
        assert_eq!(throw_speed(&[], 0.0, 1.0), None);
        assert_eq!(throw_speed(&flick[..1], 0.0, 1.0), None);
        assert_eq!(throw_speed(&flick, 110.0, 0.0), None);
    }

    #[test]
    fn a_throw_has_a_top_speed_and_is_measured_in_the_screens_own_scale() {
        let wild: Vec<Sample> = (0..5)
            .map(|i| (f64::from(i) * 10.0, f64::from(i) * 300.0, 0.0))
            .collect();
        assert!((throw_speed(&wild, 42.0, 1.0).unwrap().0 - TOP_SPEED).abs() < 1e-9);
        // 1 px/ms is a throw at 100% but only putting it down at 200%.
        let some: Vec<Sample> = (0..8)
            .map(|i| (f64::from(i) * 15.0, f64::from(i) * 15.0, 0.0))
            .collect();
        assert!(throw_speed(&some, 106.0, 1.0).is_some());
        assert_eq!(throw_speed(&some, 106.0, 2.0), None);
    }

    #[test]
    fn a_throw_slides_the_way_it_was_thrown_and_stops() {
        let end = land(Flight::new((200.0, 400.0), (1.5, 0.0)), &ONE);
        assert!(end.x > 500.0 && end.x < 800.0, "{end:?}");
        assert_eq!(end.y, 400.0);
    }

    #[test]
    fn a_throw_bounces_off_the_edge_and_stays_on_the_screen() {
        let end = land(Flight::new((1700.0, 400.0), (3.0, 0.0)), &ONE);
        assert!(end.x < 1792.0, "came back from the edge: {end:?}");
        assert!(whole_pet_on_one_screen(&end, &ONE));
    }

    #[test]
    fn every_throw_on_every_layout_lands_with_the_whole_pet_on_a_screen() {
        let layouts: [&[Area]; 3] = [
            &ONE,
            // A smaller screen on the right, lower down.
            &[
                ONE[0],
                Area {
                    x: 1920.0,
                    y: 300.0,
                    w: 1280.0,
                    h: 700.0,
                },
            ],
            // One above the other, with a taskbar between them, left of the main corner.
            &[
                Area {
                    x: -1920.0,
                    y: -1080.0,
                    w: 1920.0,
                    h: 1040.0,
                },
                Area {
                    x: -1920.0,
                    y: 0.0,
                    w: 1920.0,
                    h: 1040.0,
                },
            ],
        ];
        for areas in layouts {
            for a in areas {
                for i in 0..36 {
                    let angle = f64::from(i) * std::f64::consts::PI / 18.0;
                    for speed in [0.8, 2.0, TOP_SPEED] {
                        // Also from half outside, which a drag allows.
                        for at in [
                            (a.x + 10.0, a.y + 10.0),
                            (a.x + a.w - 64.0, a.y + a.h - 64.0),
                            (a.x - 64.0, a.y + 300.0),
                        ] {
                            let end = land(
                                Flight::new(at, (speed * angle.cos(), speed * angle.sin())),
                                areas,
                            );
                            assert!(
                                whole_pet_on_one_screen(&end, areas),
                                "{at:?} at {speed} towards {i}: {end:?}"
                            );
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn a_throw_crosses_to_the_screen_next_to_it() {
        let two = [
            ONE[0],
            Area {
                x: 1920.0,
                y: 0.0,
                w: 1920.0,
                h: 1040.0,
            },
        ];
        let end = land(Flight::new((1600.0, 400.0), (3.0, 0.0)), &two);
        assert!(end.x > 1920.0, "{end:?}");
    }

    #[test]
    fn without_a_screen_nothing_moves_far_and_it_still_ends() {
        let end = land(Flight::new((10.0, 10.0), (4.0, 4.0)), &[]);
        assert_eq!((end.x, end.y), (10.0, 10.0));
    }

    #[test]
    fn a_stroll_stays_near_home_and_on_the_screen() {
        for home in [0.0, 300.0, 1792.0] {
            for i in 0..=20 {
                let roll = f64::from(i) / 20.0;
                let to = stroll_target(home, home, SIZE, 1.0, ONE[0], roll).unwrap();
                assert!((to - home).abs() <= STROLL_RANGE && (to - home).abs() >= STROLL_MIN);
                assert!((0.0..=1792.0).contains(&to), "{home} {roll}: {to}");
            }
        }
        // After many strolls it is still near home, not wherever the last one ended.
        let mut at = 900.0;
        for i in 0..200 {
            at = stroll_target(900.0, at, SIZE, 1.0, ONE[0], f64::from(i % 7) / 6.0).unwrap();
            assert!((at - 900.0).abs() <= STROLL_RANGE);
        }
    }

    #[test]
    fn no_room_means_no_stroll_and_a_nonsense_roll_is_harmless() {
        let narrow = Area {
            x: 0.0,
            y: 0.0,
            w: 150.0,
            h: 1000.0,
        };
        assert_eq!(stroll_target(0.0, 0.0, SIZE, 1.0, narrow, 0.5), None);
        let tiny = Area { w: 100.0, ..narrow };
        assert_eq!(stroll_target(0.0, 0.0, SIZE, 1.0, tiny, 0.5), None);
        assert!(stroll_target(900.0, 900.0, SIZE, 1.0, ONE[0], f64::NAN).is_some());
        assert!(stroll_target(900.0, 900.0, SIZE, 1.0, ONE[0], 9.0).is_some());
    }
}
