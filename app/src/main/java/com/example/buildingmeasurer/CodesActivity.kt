package com.example.buildingmeasurer

import android.os.Bundle
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.viewpager2.adapter.FragmentStateAdapter
import com.example.buildingmeasurer.data.ApiClient
import com.example.buildingmeasurer.data.ApiService
import com.example.buildingmeasurer.data.Ks2ItemDto
import com.example.buildingmeasurer.databinding.ActivityCodesBinding
import com.example.buildingmeasurer.databinding.FragmentCodesListBinding
import com.example.buildingmeasurer.databinding.ItemCodeCardBinding
import com.google.android.material.tabs.TabLayoutMediator
import com.google.android.material.textfield.TextInputEditText
import kotlinx.coroutines.launch
import kotlin.math.abs

class CodesActivity : AppCompatActivity() {

    private lateinit var binding: ActivityCodesBinding
    private lateinit var apiService: ApiService
    private var projectId: Int = -1
    private var roomId: Int = -1
    private var roomName: String = ""

    private val categories = listOf("Все", "Пол", "Потолок", "Стены", "Окна", "Двери", "Кабель", "Канал")
    private val codesMap = mutableMapOf<String, MutableList<Ks2ItemDto>>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityCodesBinding.inflate(layoutInflater)
        setContentView(binding.root)

        apiService = ApiClient.apiService
        projectId = intent.getIntExtra("project_id", -1)
        roomId = intent.getIntExtra("room_id", -1)
        roomName = intent.getStringExtra("room_name") ?: "Помещение"

        if (projectId == -1) {
            Toast.makeText(this, "Ошибка: проект не найден", Toast.LENGTH_SHORT).show()
            finish()
            return
        }

        setupToolbar()
        setupTabs()
        loadCodes()
    }

    private fun setupToolbar() {
        binding.toolbar.title = "Шифры - $roomName"
        binding.toolbar.setNavigationOnClickListener {
            finish()
        }
    }

    private fun setupTabs() {
        val adapter = CodesPagerAdapter(this)
        binding.viewPager.adapter = adapter

        TabLayoutMediator(binding.tabLayout, binding.viewPager) { tab, position ->
            tab.text = categories[position]
        }.attach()
    }

    private fun loadCodes() {
        lifecycleScope.launch {
            try {
                Log.d("CodesActivity", "Загрузка шифров для проекта: $projectId")
                val response = apiService.getKs2Items(projectId)

                if (response.isSuccessful && response.body()?.success == true) {
                    val allCodes = response.body()?.data?.items ?: emptyList()
                    Log.d("CodesActivity", "Загружено шифров: ${allCodes.size}")

                    for (category in categories) {
                        codesMap[category] = mutableListOf()
                    }

                    for (code in allCodes) {
                        val category = code.category ?: "Все"
                        if (codesMap.containsKey(category)) {
                            codesMap[category]?.add(code)
                        }
                        codesMap["Все"]?.add(code)
                    }

                    (binding.viewPager.adapter as? CodesPagerAdapter)?.updateData(codesMap)
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка загрузки шифров"
                    Log.e("CodesActivity", errorMsg)
                    Toast.makeText(this@CodesActivity, errorMsg, Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("CodesActivity", "Ошибка: ${e.message}", e)
                Toast.makeText(this@CodesActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    inner class CodesPagerAdapter(activity: AppCompatActivity) : FragmentStateAdapter(activity) {

        private var currentCodesMap: Map<String, List<Ks2ItemDto>> = emptyMap()

        override fun getItemCount(): Int = categories.size

        override fun createFragment(position: Int): CodesListFragment {
            val category = categories[position]
            val codes = currentCodesMap[category] ?: emptyList()
            return CodesListFragment.newInstance(category, codes, roomId)
        }

        fun updateData(newCodesMap: Map<String, MutableList<Ks2ItemDto>>) {
            currentCodesMap = newCodesMap
            notifyDataSetChanged()
        }
    }

    class CodesListFragment : androidx.fragment.app.Fragment() {
        private var _binding: FragmentCodesListBinding? = null
        private val binding get() = _binding!!

        private var category: String = ""
        private var codes: List<Ks2ItemDto> = emptyList()
        private var roomId: Int = -1
        private lateinit var apiService: ApiService

        companion object {
            fun newInstance(category: String, codes: List<Ks2ItemDto>, roomId: Int): CodesListFragment {
                val fragment = CodesListFragment()
                fragment.category = category
                fragment.codes = codes
                fragment.roomId = roomId
                return fragment
            }
        }

        override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
            _binding = FragmentCodesListBinding.inflate(inflater, container, false)
            apiService = ApiClient.apiService
            return binding.root
        }

        override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
            super.onViewCreated(view, savedInstanceState)
            setupRecyclerView()
        }

        override fun onDestroyView() {
            super.onDestroyView()
            _binding = null
        }

        private fun setupRecyclerView() {
            val adapter = CodesAdapter(requireContext(), codes, roomId) { code, newQuantity ->
                saveActualQuantity(code, newQuantity)
            }
            binding.recyclerViewCodes.layoutManager = LinearLayoutManager(requireContext())
            binding.recyclerViewCodes.adapter = adapter

            if (codes.isEmpty()) {
                binding.textEmpty.visibility = View.VISIBLE
                binding.recyclerViewCodes.visibility = View.GONE
            } else {
                binding.textEmpty.visibility = View.GONE
                binding.recyclerViewCodes.visibility = View.VISIBLE
            }
        }

        private fun saveActualQuantity(code: Ks2ItemDto, actualQuantity: Double) {
            lifecycleScope.launch {
                try {
                    Toast.makeText(requireContext(),
                        "Сохранено: ${code.code} → ${String.format("%.2f", actualQuantity)} ${code.unit}",
                        Toast.LENGTH_SHORT).show()

                    (binding.recyclerViewCodes.adapter as? CodesAdapter)?.updateActualQuantity(code.id, actualQuantity)
                } catch (e: Exception) {
                    Toast.makeText(requireContext(), "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    class CodesAdapter(
        private val context: android.content.Context,
        private val codes: List<Ks2ItemDto>,
        private val roomId: Int,
        private val onSave: (Ks2ItemDto, Double) -> Unit
    ) : RecyclerView.Adapter<CodesAdapter.CodeViewHolder>() {

        private val actualQuantities = mutableMapOf<Int, Double?>()
        private val confirmedStatus = mutableMapOf<Int, Boolean>()

        init {
            for (code in codes) {
                actualQuantities[code.id] = code.quantity
                confirmedStatus[code.id] = false
            }
        }

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): CodeViewHolder {
            val binding = ItemCodeCardBinding.inflate(LayoutInflater.from(parent.context), parent, false)
            return CodeViewHolder(binding)
        }

        override fun onBindViewHolder(holder: CodeViewHolder, position: Int) {
            holder.bind(codes[position])
        }

        override fun getItemCount(): Int = codes.size

        fun updateActualQuantity(codeId: Int, quantity: Double) {
            actualQuantities[codeId] = quantity
            notifyDataSetChanged()
        }

        fun confirmItem(codeId: Int) {
            confirmedStatus[codeId] = true
            notifyDataSetChanged()
        }

        inner class CodeViewHolder(private val binding: ItemCodeCardBinding) : RecyclerView.ViewHolder(binding.root) {

            fun bind(code: Ks2ItemDto) {
                val positionNumber = code.positionNumber ?: ""
                binding.textPosition.text = if (positionNumber.isNotEmpty()) "№ $positionNumber" else "—"

                binding.textCode.text = code.code ?: "Без кода"
                binding.textName.text = code.workName
                binding.textQuantity.text = String.format("%.2f", code.quantity)
                binding.textUnit.text = code.unit

                val actualQuantity = actualQuantities[code.id] ?: code.quantity
                binding.textActualQuantity.text = String.format("%.2f", actualQuantity)
                binding.textActualUnit.text = code.unit

                val isConfirmed = confirmedStatus[code.id] ?: false
                val isMatch = abs(actualQuantity - code.quantity) < 0.01

                binding.layoutSyncStatus.visibility = View.VISIBLE
                if (isConfirmed) {
                    binding.imageSyncStatus.setImageResource(android.R.drawable.presence_online)
                    binding.textSyncStatus.text = "✓ Подтверждено"
                    binding.textSyncStatus.setTextColor(binding.root.context.getColor(R.color.success))
                    binding.imageSyncStatus.setColorFilter(binding.root.context.getColor(R.color.success))
                    binding.buttonConfirm.text = "✅ Подтверждено"
                    binding.buttonConfirm.isEnabled = false
                } else if (isMatch) {
                    binding.imageSyncStatus.setImageResource(android.R.drawable.presence_online)
                    binding.textSyncStatus.text = "✓ Соответствует смете"
                    binding.textSyncStatus.setTextColor(binding.root.context.getColor(R.color.success))
                    binding.imageSyncStatus.setColorFilter(binding.root.context.getColor(R.color.success))
                    binding.buttonConfirm.text = "✅ Подтвердить"
                    binding.buttonConfirm.isEnabled = true
                } else {
                    val diff = actualQuantity - code.quantity
                    val diffPercent = (diff / code.quantity) * 100
                    binding.imageSyncStatus.setImageResource(android.R.drawable.presence_away)
                    binding.textSyncStatus.text = String.format("⚠️ Отклонение: %+.2f %s (%.1f%%)", diff, code.unit, diffPercent)
                    binding.textSyncStatus.setTextColor(binding.root.context.getColor(R.color.warning))
                    binding.imageSyncStatus.setColorFilter(binding.root.context.getColor(R.color.warning))
                    binding.buttonConfirm.text = "⚠️ Подтвердить с отклонением"
                    binding.buttonConfirm.isEnabled = true
                }

                binding.buttonEdit.setOnClickListener {
                    showEditDialog(code, actualQuantity)
                }

                binding.buttonConfirm.setOnClickListener {
                    val actual = actualQuantities[code.id] ?: code.quantity
                    val match = abs(actual - code.quantity) < 0.01

                    val message = buildString {
                        appendLine("Подтверждение позиции:")
                        appendLine()
                        appendLine("📋 ${code.code}")
                        appendLine("📝 ${code.workName.take(50)}")
                        appendLine()
                        appendLine("📊 Смета: ${String.format("%.2f", code.quantity)} ${code.unit}")
                        appendLine("📏 Факт: ${String.format("%.2f", actual)} ${code.unit}")
                        if (!match) {
                            val diff = actual - code.quantity
                            val diffPercent = (diff / code.quantity) * 100
                            appendLine("📉 Разница: ${String.format("%+.2f", diff)} ${code.unit} (${String.format("%+.1f", diffPercent)}%)")
                        }
                        appendLine()
                        appendLine("Подтвердить эти данные?")
                    }

                    AlertDialog.Builder(binding.root.context)
                        .setTitle("Подтверждение")
                        .setMessage(message)
                        .setPositiveButton("Подтвердить") { _, _ ->
                            confirmItem(code.id)
                            Toast.makeText(binding.root.context,
                                "Позиция \"${code.code}\" подтверждена",
                                Toast.LENGTH_SHORT).show()
                        }
                        .setNegativeButton("Отмена", null)
                        .show()
                }
            }

            private fun showEditDialog(code: Ks2ItemDto, currentQuantity: Double) {
                val dialogView = LayoutInflater.from(context).inflate(R.layout.dialog_edit_quantity, null)
                val editTextQuantity = dialogView.findViewById<TextInputEditText>(R.id.editTextQuantity)
                val textUnit = dialogView.findViewById<TextView>(R.id.textUnit)

                textUnit.text = code.unit
                editTextQuantity.setText(String.format("%.2f", currentQuantity))

                AlertDialog.Builder(binding.root.context)
                    .setTitle("Редактировать объем")
                    .setMessage("${code.code}\n${code.workName.take(60)}")
                    .setView(dialogView)
                    .setPositiveButton("Сохранить") { _, _ ->
                        val newQuantity = editTextQuantity.text.toString().toDoubleOrNull()
                        if (newQuantity != null && newQuantity > 0) {
                            onSave(code, newQuantity)
                        } else {
                            Toast.makeText(binding.root.context, "Введите корректный объем", Toast.LENGTH_SHORT).show()
                        }
                    }
                    .setNegativeButton("Отмена", null)
                    .show()
            }
        }
    }
}