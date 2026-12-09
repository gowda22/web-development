package in.gowda.staybook;

import java.time.LocalDate;

final class ReminderDecision {
    private ReminderDecision() {}

    static boolean eligible(LocalDate due, LocalDate today, LocalDate deviceStart,
                            LocalDate residentStart, boolean globallyOn, boolean handled) {
        return globallyOn && !handled && due != null && due.equals(today)
                && residentStart != null && !due.isBefore(residentStart) && !due.isBefore(deviceStart);
    }
}
