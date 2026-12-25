import { formatSystemDate } from "@/utils/commonfunctions";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import TablePagination from "../../../components/ui/TablePagination";
import TableToolbar from "../../../components/ui/TableToolbar";

export default function ChitOfferProduct() {
  const navigate = useNavigate();
  const [offers, setOffers] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortOrder, setSortOrder] = useState("");

  const [visibleColumns, setVisibleColumns] = useState({
    offerId: true,
    image: true,
    name: true,
    weight: true,
    price: true,
    createdAt: true,
  });

  const [dateRange, setDateRange] = useState({
    from: null,
    to: null,
  });

  const columns = [
    {
      key: "offerId",
      label: "Offer ID",
    },
    {
      key: "image",
      label: "Image",
    },
    {
      key: "name",
      label: "Name",
    },
    {
      key: "weight",
      label: "Weight",
    },
    {
      key: "price",
      label: "Price",
    },
    {
      key: "createdAt",
      label: "Created Date",
    },
  ];

  const handleSort = (field) => {
    if (sortField !== field) {
      setSortField(field);
      setSortOrder("asc");
      return;
    }

    if (sortOrder === "asc") {
      setSortOrder("desc");
      return;
    }

    setSortField("");
    setSortOrder("");
  };

  const fetchOffers = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      toast.error(
        "Your session has expired. Please log in again."
      );

      localStorage.clear();
      navigate("/login");

      return;
    }
    setLoading(true);
    try {
      const response = await fetch(
        "https://dhanbill.dhandigigold.com/api/?url=get-all-offers",
        {
          method: "POST",
        }
      );

      const result = await response.json();
      console.log("All Offer result:", result);
      if (!response.ok) {
        throw new Error(
          result.message || "Failed to fetch offers."
        );
      }

      if (result.success) {
        setOffers(result.data || []);
      } else {
        toast.error(
          result.message || "Failed to fetch offers."
        );
      }
    } catch (error) {
      console.error("Fetch offers error:", error);

      toast.error(
        error.message || "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
  }, []);

  const formatDate = (date) => { return formatSystemDate(date, "-"); };

  const filteredOffers = useMemo(() => {
    let data = [...offers];
    if (search.trim()) {
      const searchValue = search.toLowerCase();

      data = data.filter((offer) =>
        [
          offer.pro_id,
          offer.Image,
          offer.Name,
          offer.Weight,
          offer.Price,
          offer.createdAt,
        ]
          .filter(
            (value) =>
              value !== null &&
              value !== undefined
          )
          .some((value) =>
            String(value)
              .toLowerCase()
              .includes(searchValue)
          )
      );
    }

    if (dateRange.from || dateRange.to) {
      data = data.filter((offer) => {
        if (!offer.createdAt) return false;

        const createdDate = new Date(offer.createdAt);

        if (dateRange.from) {
          const fromDate = new Date(dateRange.from);
          fromDate.setHours(0, 0, 0, 0);

          if (createdDate < fromDate) {
            return false;
          }
        }

        if (dateRange.to) {
          const toDate = new Date(dateRange.to);
          toDate.setHours(23, 59, 59, 999);

          if (createdDate > toDate) {
            return false;
          }
        }

        return true;
      });
    }

    if (sortField) {
      data.sort((a, b) => {
        let valueA = a[sortField];
        let valueB = b[sortField];

        // Price sorting
        if (sortField === "Price") {
          valueA = Number(valueA || 0);
          valueB = Number(valueB || 0);

          return sortOrder === "asc"
            ? valueA - valueB
            : valueB - valueA;
        }

        // Created Date sorting
        if (sortField === "createdAt") {
          valueA = new Date(
            valueA || 0
          ).getTime();

          valueB = new Date(
            valueB || 0
          ).getTime();

          return sortOrder === "asc"
            ? valueA - valueB
            : valueB - valueA;
        }

        // String sorting
        valueA = String(
          valueA ?? ""
        ).toLowerCase();

        valueB = String(
          valueB ?? ""
        ).toLowerCase();

        if (valueA < valueB) {
          return sortOrder === "asc" ? -1 : 1;
        }

        if (valueA > valueB) {
          return sortOrder === "asc" ? 1 : -1;
        }

        return 0;
      });
    }
    return data;
  }, [
    offers,
    search,
    dateRange,
    sortField,
    sortOrder,
  ]);

  const totalCount = filteredOffers.length;
  const totalPages = Math.max(
    1,
    Math.ceil(totalCount / limit)
  );
  const paginatedOffers = useMemo(() => {
    const startIndex = (page - 1) * limit;
    return filteredOffers.slice(
      startIndex,
      startIndex + limit
    );
  }, [
    filteredOffers,
    page,
    limit,
  ]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  return (
    <>
      <div className="mb-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <h2 className="text-3xl font-bold text-green-800">
          Chit Offer Product
        </h2>
      </div>

      <TableToolbar
        search={search}
        setSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search Offer..."
        filters={[]}
        onFilterChange={() => { }}
        dateRange={dateRange}
        setDateRange={(value) => {
          setDateRange(value);
          setPage(1);
        }}
        columns={columns}
        visibleColumns={visibleColumns}
        setVisibleColumns={setVisibleColumns}
        onClear={() => {
          setSearch("");
          setDateRange({
            from: null,
            to: null,
          });
          setSortField("");
          setSortOrder("");
          setPage(1);
        }}
      />

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-4 text-left">
                  SNo
                </th>
                {visibleColumns.offerId && (
                  <th
                    onClick={() =>
                      handleSort("pro_id")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Offer ID
                      {sortField === "pro_id" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}

                    </div>
                  </th>
                )}

                {visibleColumns.image && (
                  <th
                    onClick={() =>
                      handleSort("Image")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Image
                      {sortField === "Image" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}

                    </div>
                  </th>
                )}

                {visibleColumns.name && (
                  <th
                    onClick={() =>
                      handleSort("Name")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">

                      Name

                      {sortField === "Name" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}

                    </div>
                  </th>
                )}

                {visibleColumns.weight && (
                  <th
                    onClick={() =>
                      handleSort("Weight")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Weight
                      {sortField === "Weight" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}

                    </div>
                  </th>
                )}

                {visibleColumns.price && (
                  <th
                    onClick={() =>
                      handleSort("Price")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Price
                      {sortField === "Price" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}

                    </div>
                  </th>
                )}

                {visibleColumns.createdAt && (
                  <th
                    onClick={() =>
                      handleSort("createdAt")
                    }
                    className="cursor-pointer select-none px-6 py-4 text-left"
                  >
                    <div className="flex items-center gap-2">
                      Created Date
                      {sortField === "createdAt" ? (
                        sortOrder === "asc" ? (
                          <span>▲</span>
                        ) : (
                          <span>▼</span>
                        )
                      ) : (
                        <span className="text-gray-400">
                          ⇅
                        </span>
                      )}
                    </div>
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center"
                  >
                    Loading...
                  </td>
                </tr>
              ) : paginatedOffers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-gray-500"
                  >
                    No Offers Found
                  </td>
                </tr>
              ) : (
                paginatedOffers.map(
                  (offer, index) => (
                    <tr
                      key={
                        offer.pro_id ||
                        index
                      }
                      className="border-t"
                    >

                      <td className="px-6 py-4">
                        {(page - 1) *
                          limit +
                          index +
                          1}
                      </td>

                      {/* Offer ID */}

                      {visibleColumns.offerId && (
                        <td className="px-6 py-4">

                          <span
                            className="
                              rounded-lg
                              bg-green-50
                              px-3
                              py-1.5
                              font-semibold
                              text-green-700
                            "
                          >
                            {offer.pro_id || "-"}
                          </span>

                        </td>
                      )}

                      {visibleColumns.image && (
                        <td className="px-6 py-4">
                          {offer.Image || "-"}
                        </td>
                      )}

                      {visibleColumns.name && (
                        <td className="px-6 py-4 font-medium">
                          {offer.Name || "-"}
                        </td>
                      )}

                      {visibleColumns.weight && (
                        <td className="px-6 py-4">
                          {offer.Weight || "-"}
                        </td>
                      )}

                      {visibleColumns.price && (
                        <td className="px-6 py-4">
                          ₹
                          {Number(
                            offer.Price || 0
                          ).toFixed(2)}
                        </td>
                      )}

                      {visibleColumns.createdAt && (
                        <td className="px-6 py-4">
                          {formatDate(
                            offer.createdAt
                          )}
                        </td>
                      )}
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      </div>
    </>
  );
}