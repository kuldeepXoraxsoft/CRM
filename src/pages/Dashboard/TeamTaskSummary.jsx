import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { tasksApi } from "../../api/Tasksapi";

export default function TeamTaskSummary({
  refreshKey = 0,
  onSelectEmployee,
  selectedEmployeeId = null,
}) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    setLoading(true);

    tasksApi.summary()
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading) return <div>Loading team tasks...</div>;

  const employees = summary?.employees || [];

  return (
    <div className="rounded-xl border bg-white">
      <div className="flex items-center gap-2 p-4 border-b">
        <Users size={18} />
        <h3 className="font-semibold">Team Tasks Overview</h3>
      </div>

      <div className="divide-y">
        {employees.map((employee) => {
          const selected =
            selectedEmployeeId === employee.userId;

          return (
            <button
              key={employee.userId}
              type="button"
              onClick={() =>
                onSelectEmployee?.(
                  selected ? null : employee
                )
              }
              className={`w-full flex items-center gap-3 p-4 text-left border-l-4 transition-colors ${
                selected
                  ? "bg-green-50 border-green-500"
                  : "border-transparent hover:bg-gray-50"
              }`}
            >
              <div className="flex-1 min-w-0">
                <p className="font-medium">
                  {employee.name}
                </p>
                <p className="text-xs text-gray-500">
                  {employee.role}
                </p>
              </div>

              <div className="text-center min-w-14">
                <p className="text-xs text-gray-500">Total</p>
                <p className="font-semibold">
                  {employee.total ?? 0}
                </p>
              </div>

              <div className="text-center min-w-14">
                <p className="text-xs text-gray-500">Pending</p>
                <p className="font-semibold text-orange-600">
                  {employee.open ?? employee.pending ?? 0}
                </p>
              </div>

              <div className="text-center min-w-14">
                <p className="text-xs text-gray-500">Overdue</p>
                <p className="font-semibold text-red-600">
                  {employee.overdue ?? 0}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}