# INFINITIX CAR: which entity is which value

Found by the entity's translation key on the chosen device, so renamed entities still work. Any value can be pointed to another entity, or hidden, in step 4 of adding a car.

| Value | Chery Connect | Tesla Fleet, Teslemetry, Tessie |
|---|---|---|
| `battery` | sensor.ev_battery_level (through iPointer) | sensor.charge_state_battery_level, sensor.charge_state_usable_battery_level |
| `ev_range` | sensor.electric_range (through iPointer) | sensor.charge_state_battery_range |
| `fuel` | sensor.fuel_level | not reported |
| `fuel_range` | sensor.range | not reported |
| `total_range` | not reported | not reported |
| `odometer` | sensor.odometer | sensor.vehicle_state_odometer |
| `speed` | sensor.speed | sensor.drive_state_speed |
| `charging` | binary_sensor.charging (through iPointer) | sensor.charge_state_charging_state |
| `charge_state` | sensor.charge_status (through iPointer) | sensor.charge_state_charging_state |
| `charge_power` | not reported | sensor.charge_state_charger_power |
| `charge_left` | sensor.charge_time_remaining (through iPointer) | sensor.charge_state_minutes_to_full_charge |
| `charge_energy` | not reported | sensor.charge_state_charge_energy_added |
| `charge_volt` | not reported | sensor.charge_state_charger_voltage |
| `charge_amp` | not reported | sensor.charge_state_charger_actual_current |
| `plugged` | not reported | binary_sensor.charge_state_conn_charge_cable |
| `v12` | sensor.battery_voltage | not reported |
| `engine` | binary_sensor.engine_on | not reported |
| `locked` | not reported | lock.vehicle_state_locked |
| `door_fl` | not reported | binary_sensor.vehicle_state_df |
| `door_fr` | not reported | binary_sensor.vehicle_state_pf |
| `door_rl` | not reported | binary_sensor.vehicle_state_dr |
| `door_rr` | not reported | binary_sensor.vehicle_state_pr |
| `window_fl` | not reported | binary_sensor.vehicle_state_fd_window |
| `window_fr` | not reported | binary_sensor.vehicle_state_fp_window |
| `window_rl` | not reported | binary_sensor.vehicle_state_rd_window |
| `window_rr` | not reported | binary_sensor.vehicle_state_rp_window |
| `trunk` | not reported | cover.vehicle_state_rt |
| `hood` | not reported | cover.vehicle_state_ft |
| `tire_fl` | sensor.tyre_pressure_front_left | sensor.vehicle_state_tpms_pressure_fl |
| `tire_fr` | sensor.tyre_pressure_front_right | sensor.vehicle_state_tpms_pressure_fr |
| `tire_rl` | sensor.tyre_pressure_rear_left | sensor.vehicle_state_tpms_pressure_rl |
| `tire_rr` | sensor.tyre_pressure_rear_right | sensor.vehicle_state_tpms_pressure_rr |
| `tire_warn` | binary_sensor.tyre_pressure_low | not reported |
| `temp_in` | not reported | sensor.climate_state_inside_temp |
| `temp_out` | not reported | sensor.climate_state_outside_temp |
| `temp_set` | not reported | sensor.climate_state_driver_temp_setting |
| `climate` | not reported | climate.driver_temp, climate.primary |
| `location` | device_tracker.location | device_tracker.location |
| `dist_today` | sensor.distance_today | not reported |
| `dist_month` | sensor.distance_this_month | not reported |
| `last_trip` | sensor.last_trip | not reported |
| `cons_kwh` | not reported | not reported |
| `cons_l` | not reported | not reported |
| `service_date` | sensor.next_service | not reported |
| `licence_date` | sensor.licence_date | not reported |
| `insurance_date` | sensor.insurance_date | not reported |

`total_range` is the sum of the two ranges when both are known (marked "calculated"). Doors, windows, trunk, hood, lock, climate, inside temperature and charge power are **not reported by Chery Connect**: a real Tiggo 8 shows "not supported" there, although the reference pictures show values.
`cons_kwh` and `cons_l` are shown only when a person points them to an entity.
Keys were read from the source of hass-chery-connect-il 0.3.1 and Home Assistant 2026.12.3.
