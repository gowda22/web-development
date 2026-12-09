package in.gowda.staybook;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;

final class RentDates {
    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    private RentDates() {}

    static LocalDate anniversary(LocalDate joined, YearMonth month) {
        return month.atDay(Math.min(joined.getDayOfMonth(), month.lengthOfMonth()));
    }

    static LocalDate activeCycle(LocalDate joined, LocalDate from, LocalDate today) {
        YearMonth month = YearMonth.from(today);
        LocalDate due = anniversary(joined, month);
        if (due.isAfter(today)) due = anniversary(joined, month.minusMonths(1));
        return due.isAfter(joined) && !due.isBefore(from) ? due : null;
    }

    static ZonedDateTime morning(LocalDate date) {
        return date.atTime(9, 0).atZone(INDIA);
    }

    static ZonedDateTime nextDue(LocalDate joined, LocalDate from, LocalDate today) {
        LocalDate earliest = today.plusDays(1);
        if (from.isAfter(earliest)) earliest = from;
        LocalDate first = anniversary(joined, YearMonth.from(joined).plusMonths(1));
        if (first.isAfter(earliest)) earliest = first;
        YearMonth month = YearMonth.from(earliest);
        LocalDate due = anniversary(joined, month);
        if (due.isBefore(earliest)) due = anniversary(joined, month.plusMonths(1));
        return morning(due);
    }
}
