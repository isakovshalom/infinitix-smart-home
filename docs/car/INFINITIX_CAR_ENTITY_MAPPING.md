# INFINITIX CAR: which entity is which value

Found by the entity's translation key on the chosen device, so renamed entities still work. Any value can be pointed to another entity, or hidden, in step 4 of adding a car.

| Value | Chery Connect | Tesla Fleet, Teslemetry, Tessie | BYD Vehicle |
|---|---|---|---|
| `battery` | sensor.ev_battery_level (through iPointer) | sensor.charge_state_battery_level, sensor.charge_state_usable_battery_level | sensor.elec_percent |
| `ev_range` | sensor.electric_range (through iPointer) | sensor.charge_state_battery_range | sensor.endurance_mileage |
| `fuel` | sensor.fuel_level | not reported | sensor.oil_percent |
| `fuel_range` | sensor.range | not reported | sensor.oil_endurance |
| `total_range` | not reported | not reported | not reported |
| `odometer` | sensor.odometer | sensor.vehicle_state_odometer | sensor.total_mileage |
| `speed` | sensor.speed | sensor.drive_state_speed | sensor.speed |
| `charging` | binary_sensor.charging (through iPointer) | sensor.charge_state_charging_state | binary_sensor.is_charging |
| `charge_state` | sensor.charge_status (through iPointer) | sensor.charge_state_charging_state | not reported |
| `charge_power` | not reported | sensor.charge_state_charger_power | not reported |
| `charge_left` | sensor.charge_time_remaining (through iPointer) | sensor.charge_state_minutes_to_full_charge | sensor.charge_remaining_time |
| `charge_energy` | not reported | sensor.charge_state_charge_energy_added | not reported |
| `charge_volt` | not reported | sensor.charge_state_charger_voltage | not reported |
| `charge_amp` | not reported | sensor.charge_state_charger_actual_current | not reported |
| `plugged` | not reported | binary_sensor.charge_state_conn_charge_cable | binary_sensor.is_charger_connected |
| `power_on` | not reported | not reported | binary_sensor.vehicle_state |
| `doors_any` | not reported | not reported | binary_sensor.is_any_door_open |
| `windows_any` | not reported | not reported | binary_sensor.is_any_window_open |
| `v12` | sensor.battery_voltage | not reported | not reported |
| `engine` | binary_sensor.engine_on | not reported | not reported |
| `locked` | not reported | lock.vehicle_state_locked | lock.lock, binary_sensor.is_locked |
| `door_fl` | not reported | binary_sensor.vehicle_state_df | binary_sensor.left_front_door |
| `door_fr` | not reported | binary_sensor.vehicle_state_pf | binary_sensor.right_front_door |
| `door_rl` | not reported | binary_sensor.vehicle_state_dr | binary_sensor.left_rear_door |
| `door_rr` | not reported | binary_sensor.vehicle_state_pr | binary_sensor.right_rear_door |
| `window_fl` | not reported | binary_sensor.vehicle_state_fd_window | binary_sensor.left_front_window |
| `window_fr` | not reported | binary_sensor.vehicle_state_fp_window | binary_sensor.right_front_window |
| `window_rl` | not reported | binary_sensor.vehicle_state_rd_window | binary_sensor.left_rear_window |
| `window_rr` | not reported | binary_sensor.vehicle_state_rp_window | binary_sensor.right_rear_window |
| `trunk` | not reported | cover.vehicle_state_rt | binary_sensor.trunk_lid |
| `hood` | not reported | cover.vehicle_state_ft | binary_sensor.forehold |
| `tire_fl` | sensor.tyre_pressure_front_left | sensor.vehicle_state_tpms_pressure_fl | sensor.left_front_tire_pressure |
| `tire_fr` | sensor.tyre_pressure_front_right | sensor.vehicle_state_tpms_pressure_fr | sensor.right_front_tire_pressure |
| `tire_rl` | sensor.tyre_pressure_rear_left | sensor.vehicle_state_tpms_pressure_rl | sensor.left_rear_tire_pressure |
| `tire_rr` | sensor.tyre_pressure_rear_right | sensor.vehicle_state_tpms_pressure_rr | sensor.right_rear_tire_pressure |
| `tire_warn` | binary_sensor.tyre_pressure_low | not reported | binary_sensor.tirepressure_system |
| `temp_in` | not reported | sensor.climate_state_inside_temp | sensor.temp_in_car |
| `temp_out` | not reported | sensor.climate_state_outside_temp | sensor.temp_out_car |
| `temp_set` | not reported | sensor.climate_state_driver_temp_setting | not reported |
| `climate` | not reported | climate.driver_temp, climate.primary | binary_sensor.ac_running, climate.climate |
| `location` | device_tracker.location | device_tracker.location | device_tracker.location |
| `dist_today` | sensor.distance_today | not reported | not reported |
| `dist_month` | sensor.distance_this_month | not reported | not reported |
| `last_trip` | sensor.last_trip | not reported | not reported |
| `cons_kwh` | not reported | not reported | sensor.last_50km_avg_ev_consumption |
| `cons_l` | not reported | not reported | sensor.last_50km_avg_fuel_consumption |
| `service_date` | sensor.next_service | not reported | not reported |
| `licence_date` | sensor.licence_date | not reported | not reported |
| `insurance_date` | sensor.insurance_date | not reported | not reported |
| `charge_limit` | not reported | number.charge_state_charge_limit_soc | not reported |
| `port_open` | not reported | cover.charge_state_charge_port_door_open, binary_sensor.charge_state_charge_port_door_open | not reported |
| `capacity_left` | not reported | sensor.charge_state_energy_remaining | not reported |
| `awake` | not reported | binary_sensor.state | not reported |
| `shift` | not reported | sensor.drive_state_shift_state | not reported |
| `sentry` | not reported | switch.vehicle_state_sentry_mode | binary_sensor.sentry_status |
| `keeper` | not reported | climate.driver_temp, climate.primary | not reported |
| `cabin_protect` | not reported | climate.climate_state_cabin_overheat_protection | not reported |
| `seat_l` | not reported | select.climate_state_seat_heater_left | not reported |
| `seat_r` | not reported | select.climate_state_seat_heater_right | not reported |
| `wheel_heat` | not reported | select.climate_state_steering_wheel_heat_level, switch.climate_state_steering_wheel_heater | not reported |
| `software` | not reported | update.vehicle_state_software_update_status, update.update | update.firmware (the update entity, which has no key) |
| `update_ready` | not reported | update.vehicle_state_software_update_status, update.update | update.firmware (the update entity, which has no key) |

`total_range` is the sum of the two ranges when both are known (marked "calculated"). Doors, windows, trunk, hood, lock, climate, inside temperature and charge power are **not reported by Chery Connect**: a real Tiggo 8 shows "not supported" there, although the reference pictures show values.
`cons_kwh` and `cons_l` are shown only when a person points them to an entity.
Keys were read from the source of hass-chery-connect-il 0.3.1 and Home Assistant 2026.12.3.
BYD: single doors and windows, trunk, hood, "car is on" and consumption are switched off by default in BYD Vehicle and appear after their entities are switched on. It reports no 12V voltage. "Any door open" also covers trunk and hood, and says "no" even when the car sent nothing.

Tesla: the integration repeats the last values while the car sleeps and does not wake it. The time shown is then the moment the car fell asleep, and after six hours the values are marked old. No 12V voltage is reported, so none is shown.
Charging history: energy counted by the car (`charge_energy`), else worked out from the charging power, else estimated from the battery level and the capacity entered for the car. Each row says which. Measured and estimated energy are never added together.
